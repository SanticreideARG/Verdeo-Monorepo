import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { NearestNeighborRouteOptimizer } from '@verdeo/routing';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PostgresDeliveryService } from './repositories/postgres-delivery-service.js';
import type { Database } from './index.js';
import * as schema from './schema/index.js';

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
const CUSTOMER_A = 'c0000000-0000-4000-8000-000000000001';
const CUSTOMER_B = 'c0000000-0000-4000-8000-000000000002';
const CYCLE = 'd0000000-0000-4000-8000-000000000001';
const MENU = 'e0000000-0000-4000-8000-000000000001';
const ADDRESS_A = '0c000000-0000-4000-8000-000000000001';
const ADDRESS_B = '0c000000-0000-4000-8000-000000000002';
const ZONE = '0d000000-0000-4000-8000-000000000001';
const ZONE_SUR = '0d000000-0000-4000-8000-000000000002';
const ORDER_A = '0a000000-0000-4000-8000-000000000001';
const ORDER_B = '0a000000-0000-4000-8000-000000000002';
const USER_REPARTIDOR = 'f0000000-0000-4000-8000-000000000001';
const FAMILY_KETO = '0b000000-0000-4000-8000-000000000001';
const FAMILY_INTUITIVO = '0b000000-0000-4000-8000-000000000002';
const SIZE = '0e000000-0000-4000-8000-000000000001';
const VARIANT_KETO = '0f000000-0000-4000-8000-000000000001';
const VARIANT_INTUITIVO = '0f000000-0000-4000-8000-000000000002';

const seed = `
  insert into operating_sites (id, slug, display_name, order_prefix, origin_latitude, origin_longitude)
  values ('${SITE}', 'cipolletti', 'Cipolletti', 'CIP', 0, 0);
  insert into geographic_zones (id, operating_site_id, slug, display_name)
  values ('${ZONE}', '${SITE}', 'centro', 'Centro'),
         ('${ZONE_SUR}', '${SITE}', 'sur', 'Sur');
  insert into customers (id, display_name) values
    ('${CUSTOMER_A}', 'Ana Gómez'),
    ('${CUSTOMER_B}', 'Bruno Díaz');
  insert into customer_addresses (id, customer_id, label, written_address, geographic_zone_id, latitude, longitude)
  values
    ('${ADDRESS_A}', '${CUSTOMER_A}', 'Casa', 'Calle 1', '${ZONE}', 0, 3),
    ('${ADDRESS_B}', '${CUSTOMER_B}', 'Casa', 'Calle 2', '${ZONE}', 0, 1);
  insert into sales_cycles (id, alias, open_at, partial_kitchen_cutoff_at, close_at)
  values ('${CYCLE}', 'Semana 34', '2026-08-20T12:00:00Z', '2026-08-25T23:00:00Z',
          '2026-08-26T22:00:00Z');
  insert into weekly_menus (id, sales_cycle_id, status)
  values ('${MENU}', '${CYCLE}', 'PUBLISHED');
  insert into users (id, display_name) values ('${USER_REPARTIDOR}', 'Diego Reparto');

  insert into orders (id, public_number, customer_id, sales_cycle_id, weekly_menu_id, source,
                      status, delivery_date, delivery_address_id, delivery_address_snapshot,
                      payment_expectation, total_minor, operating_site_id)
  values
    ('${ORDER_A}', 'CIP-00001', '${CUSTOMER_A}', '${CYCLE}', '${MENU}', 'web', 'CONFIRMED',
     '2026-08-26', '${ADDRESS_A}', 'Calle 1', 'efectivo', 25000, '${SITE}'),
    ('${ORDER_B}', 'CIP-00002', '${CUSTOMER_B}', '${CYCLE}', '${MENU}', 'web', 'CONFIRMED',
     '2026-08-26', '${ADDRESS_B}', 'Calle 2', 'transferencia', 30000, '${SITE}');

  insert into product_families (id, code, display_name, kind) values
    ('${FAMILY_KETO}', 'keto', 'Menú Keto', 'FIXED'),
    ('${FAMILY_INTUITIVO}', 'intuitivo', 'Intuitivo', 'COMPOSABLE');
  insert into product_sizes (id, code, display_name) values ('${SIZE}', '400', '400 g');
  insert into product_variants (id, product_family_id, product_size_id, code, display_name) values
    ('${VARIANT_KETO}', '${FAMILY_KETO}', '${SIZE}', 'keto-400', 'Keto 400'),
    ('${VARIANT_INTUITIVO}', '${FAMILY_INTUITIVO}', '${SIZE}', 'int-400', 'Intuitivo 400');
  insert into order_items (order_id, product_variant_id, product_name_snapshot, variant_snapshot,
                           quantity_units, unit_price_minor, total_minor)
  values
    ('${ORDER_A}', '${VARIANT_INTUITIVO}', 'Intuitivo', '250', 1, 25000, 25000),
    ('${ORDER_B}', '${VARIANT_KETO}', 'Menú Keto', '400', 2, 15000, 30000);
`;

const CONTEXT = { correlationId: 'test', requestId: 'test', source: 'test' };

let close: (() => Promise<void>) | null = null;

afterEach(async () => {
  await close?.();
  close = null;
});

function stubMessaging() {
  return { sendToCustomer: vi.fn(() => Promise.resolve({ sent: true })) };
}

async function seededService(messaging = stubMessaging()) {
  const { client, close: closeDatabase, db } = await migratedDatabase();
  close = closeDatabase;
  await client.exec(seed);
  return {
    client,
    db,
    messaging,
    service: new PostgresDeliveryService(db, new NearestNeighborRouteOptimizer(), messaging),
  };
}

describe('createRoute', () => {
  it('proposes a draft route sequencing both confirmed orders by distance from the origin', async () => {
    const { service } = await seededService();

    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    expect(route?.status).toBe('draft');
    expect(route?.stops).toHaveLength(2);
    // Origin is (0,0); B is closer (longitude 1) than A (longitude 3).
    expect(route?.stops.map((stop) => stop.orderId)).toEqual([ORDER_B, ORDER_A]);
    // Variedad y tamaño, que es lo que el repartidor busca en la caja: el Intuitivo no lleva sus
    // platos (ni el nombre, que ya encabeza la parada).
    expect(route?.stops.map((stop) => stop.detail)).toEqual(['Menú Keto 400 ×2', 'Intuitivo 250']);
  });

  it('arma la hoja de una zona sola y deja afuera las paradas de las otras', async () => {
    const { client, service } = await seededService();
    // Bruno se muda a Sur; Ana se queda en Centro.
    await client.exec(
      `update customer_addresses set geographic_zone_id = '${ZONE_SUR}' where id = '${ADDRESS_B}';`,
    );

    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT, ZONE);

    /*
     * El reparto sale por zona: una hoja con toda la ciudad obliga a cruzarla de ida y vuelta. La
     * zona se toma de la dirección de entrega, no del cliente, que es lo mismo que decide de qué
     * ciudad es el pedido (ADR-031).
     */
    expect(route?.stops.map((stop) => stop.orderId)).toEqual([ORDER_A]);
  });

  it('sin zona sigue tomando la ciudad entera', async () => {
    const { client, service } = await seededService();
    await client.exec(
      `update customer_addresses set geographic_zone_id = '${ZONE_SUR}' where id = '${ADDRESS_B}';`,
    );

    // La zona es opcional: quien no la elige arma la hoja como se armaba siempre.
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    expect(route?.stops).toHaveLength(2);
  });

  // Neuquén y Plottier salen en el mismo reparto (2026-11-05): una hoja junta varias zonas.
  it('arma una hoja con varias zonas juntas', async () => {
    const { client, service } = await seededService();
    await client.exec(
      `update customer_addresses set geographic_zone_id = '${ZONE_SUR}' where id = '${ADDRESS_B}';`,
    );

    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT, [
      ZONE,
      ZONE_SUR,
    ]);
    expect(route?.stops).toHaveLength(2);
    expect(await service.routableDates(SITE, [ZONE, ZONE_SUR])).toEqual([
      { deliveryDate: '2026-08-26', geocoded: 0, routed: 2, total: 2 },
    ]);
  });

  it('excludes an order already on an active route', async () => {
    const { service } = await seededService();
    await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    const second = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    expect(second?.stops).toHaveLength(0);
  });
});

// El enlace de cada día en Pedidos pide sólo las hojas de los días a la vista (2026-11-28).
describe('listRoutes por rango de fechas', () => {
  it('trae sólo las hojas entre from y to, con sus paradas contadas', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    expect(await service.listRoutes(SITE, { from: '2026-08-26', to: '2026-08-26' })).toEqual([
      expect.objectContaining({ deliveryDate: '2026-08-26', id: route?.id, stopCount: 2 }),
    ]);
    expect(await service.listRoutes(SITE, { from: '2026-08-27' })).toEqual([]);
    expect(await service.listRoutes(SITE, { to: '2026-08-25' })).toEqual([]);
    expect(await service.listRoutes(SITE)).toHaveLength(1);
  });
});

describe('publishRoute', () => {
  it('moves a draft route to published and refuses a second publish', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    const published = await service.publishRoute(route!.id, CONTEXT);
    expect(published?.status).toBe('published');

    await expect(service.publishRoute(route!.id, CONTEXT)).rejects.toThrow(/borrador/);
  });
});

describe('estado de una parada', () => {
  it('marks a stop delivered and transitions the underlying order', async () => {
    const { db, service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    const stop = route!.stops[0]!;

    await service.updateStopStatus(stop.id, 'delivered', USER_REPARTIDOR, CONTEXT);

    const [order] = await db
      .select({ status: schema.orders.status })
      .from(schema.orders)
      .where(eq(schema.orders.id, stop.orderId));
    expect(order?.status).toBe('DELIVERED');
  });
});

describe('reorderStops', () => {
  it('rewrites sequence without violating the unique (route, sequence) index', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    const [first, second] = route!.stops;

    const reordered = await service.reorderStops(route!.id, [second!.id, first!.id]);

    expect(reordered?.stops.map((stop) => stop.id)).toEqual([second!.id, first!.id]);
  });
});

describe('editar una hoja publicada', () => {
  it('saca una parada, la ofrece de nuevo y la vuelve a sumar al final', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    await service.publishRoute(route!.id, CONTEXT);
    const [first] = route!.stops;

    const without = await service.removeStop(route!.id, first!.id, CONTEXT);
    expect(without?.stops.map((stop) => [stop.orderId, stop.sequence])).toEqual([[ORDER_A, 1]]);

    const available = await service.availableOrders(route!.id);
    expect(available.map((order) => [order.id, order.located])).toEqual([[ORDER_B, true]]);

    const back = await service.addStops(route!.id, [ORDER_B], CONTEXT);
    expect(back?.status).toBe('published');
    expect(back?.stops.map((stop) => [stop.orderId, stop.sequence])).toEqual([
      [ORDER_A, 1],
      [ORDER_B, 2],
    ]);
    await expect(service.addStops(route!.id, [ORDER_B], CONTEXT)).rejects.toThrow(/otra hoja/);
  });

  it('no saca una parada entregada', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    await service.publishRoute(route!.id, CONTEXT);
    const stop = route!.stops[0]!;
    await service.updateStopStatus(stop.id, 'delivered', USER_REPARTIDOR, CONTEXT);

    await expect(service.removeStop(route!.id, stop.id, CONTEXT)).rejects.toThrow(/entregó/);
  });
});

describe('triggerMessage', () => {
  it('sends the configured template for the action', async () => {
    const { db, messaging, service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    const stop = route!.stops[0]!;
    await db.insert(schema.messageTemplates).values({
      actionKey: 'ON_MY_WAY',
      body: 'Estoy en camino!',
      displayName: 'En camino',
      key: 'on-my-way',
    });

    const result = await service.triggerMessage(stop.id, 'ON_MY_WAY', CONTEXT);

    expect(result).toEqual({ sent: true });
    expect(messaging.sendToCustomer).toHaveBeenCalledWith(
      expect.any(String),
      SITE,
      'Estoy en camino!',
      expect.objectContaining({ correlationId: 'test' }),
    );
  });

  it('returns no_template when nothing is configured for the action', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    const stop = route!.stops[0]!;

    const result = await service.triggerMessage(stop.id, 'AT_ADDRESS', CONTEXT);

    expect(result).toEqual({ reason: 'no_template', sent: false });
  });
});

describe('deleteRoute', () => {
  it('borra una propuesta y devuelve sus pedidos al pozo de ruteables', async () => {
    const { service } = await seededService();
    const first = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    expect(first?.stops).toHaveLength(2);

    await service.deleteRoute(first!.id, CONTEXT);

    /*
     * `createRoute` excluye lo que está en una ruta activa. Si borrar no devolviera los pedidos al
     * pozo, una propuesta descartada dejaría esos pedidos sin poder entrar en ninguna otra hoja —
     * invisibles, y sin nada que lo explique.
     */
    const second = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    expect(second?.stops).toHaveLength(2);
  });

  it('borra también una ruta publicada, sin tocar sus pedidos', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    await service.publishRoute(route!.id, CONTEXT);

    // Una hoja es orden interno, no un documento (2026-11-09).
    await expect(service.deleteRoute(route!.id, CONTEXT)).resolves.toMatchObject({ deleted: true });
  });

  it('deja el rastro en auditoría antes de borrar', async () => {
    const { db, service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    await service.deleteRoute(route!.id, CONTEXT);

    const events = await db.select().from(schema.auditEvents);
    expect(events.some((event) => event.action === 'delivery.route_deleted')).toBe(true);
  });
});

describe('routableDates', () => {
  it('dice qué días tienen pedidos y cuántos se pueden rutear', async () => {
    const { service } = await seededService();

    const dates = await service.routableDates(SITE);

    /*
     * Esto es lo que el formulario necesita para no fallar en silencio: la fecha de entrega de un
     * pedido es la del cierre de su semana, no "mañana", y el campo de fecha libre con "mañana" por
     * defecto proponía rutas para días vacíos y contestaba "0 paradas" sin decir por qué.
     */
    expect(dates).toEqual([{ deliveryDate: '2026-08-26', geocoded: 2, routed: 0, total: 2 }]);
  });

  it('descuenta los que ya están en una ruta', async () => {
    const { service } = await seededService();
    await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    const [date] = await service.routableDates(SITE);

    // "Hay 2 pedidos y 0 paradas" tiene dos causas muy distintas; sin separarlas no hay forma de
    // saber qué hacer al respecto.
    expect(date).toEqual({ deliveryDate: '2026-08-26', geocoded: 0, routed: 2, total: 2 });
  });

  it('separa los que no se pueden rutear por falta de coordenadas', async () => {
    const { client, service } = await seededService();
    await client.exec(
      `update customer_addresses set latitude = null, longitude = null where id = '${ADDRESS_B}';`,
    );

    const [date] = await service.routableDates(SITE);

    expect(date).toEqual({ deliveryDate: '2026-08-26', geocoded: 1, routed: 0, total: 2 });
  });

  it('acota a una zona cuando se pide', async () => {
    const { client, service } = await seededService();
    await client.exec(
      `update customer_addresses set geographic_zone_id = '${ZONE_SUR}' where id = '${ADDRESS_B}';`,
    );

    const [date] = await service.routableDates(SITE, ZONE);

    expect(date?.geocoded).toBe(1);
  });
});

describe('un pedido marcado listo sigue siendo ruteable', () => {
  it('lo incluye en la hoja, igual que a uno confirmado', async () => {
    const { client, service } = await seededService();
    // Cocina marca listo por zona: es como trabaja, y es el estado del pedido que hay que repartir.
    await client.exec(`update orders set status = 'READY' where id = '${ORDER_A}';`);

    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    /*
     * Tomando sólo CONFIRMED, marcar los pedidos listos los sacaba del pozo de ruteo y la ciudad
     * entera se volvía irruteable sin que nada lo dijera: "no hay pedidos confirmados y
     * geocodificados para esa fecha" con veintiséis pedidos listos esperando el reparto.
     */
    expect(route?.stops).toHaveLength(2);
  });

  it('también los cuenta al decir qué días se pueden rutear', async () => {
    const { client, service } = await seededService();
    await client.exec(`update orders set status = 'READY' where id = '${ORDER_A}';`);

    const [date] = await service.routableDates(SITE);

    expect(date?.geocoded).toBe(2);
  });

  it('no toma borradores ni cancelados', async () => {
    const { client, service } = await seededService();
    await client.exec(`update orders set status = 'DRAFT' where id = '${ORDER_A}';`);
    await client.exec(`update orders set status = 'CANCELLED' where id = '${ORDER_B}';`);

    // Un borrador todavía no está vendido y un cancelado no se reparte.
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    expect(route?.stops).toHaveLength(0);
  });
});

describe('el enlace de la ruta', () => {
  it('se genera desde que la hoja existe', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    await expect(service.issueRouteLink(route!.id, 24, CONTEXT)).resolves.toHaveProperty('token');
  });

  it('abre la hoja del día con lo que hace falta para entregar', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    await service.publishRoute(route!.id, CONTEXT);

    const { token } = await service.issueRouteLink(route!.id, 24, CONTEXT);
    const sheet = await service.routeSheetByToken(token);

    expect(sheet?.stops).toHaveLength(2);
    expect(sheet?.stops[0]?.detail).toBe('Menú Keto 400 ×2');
    expect(sheet?.stopCount).toBe(2);
    // Nombre de pila y nada más: el enlace viaja por WhatsApp y puede terminar en cualquier lado.
    expect(JSON.stringify(sheet)).not.toContain('Gómez');
    expect(JSON.stringify(sheet)).not.toContain('Díaz');
  });

  it('parte el total en efectivo y transferencia, y las transferencias en cobradas y no', async () => {
    const { client, service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    await service.publishRoute(route!.id, CONTEXT);
    const { token } = await service.issueRouteLink(route!.id, 24, CONTEXT);

    // Quien reparte sólo ve el efectivo (2026-10-25): de la transferencia no le llega monto ni medio.
    const sheet = await service.routeSheetByToken(token);
    expect(sheet).toMatchObject({ cashMinor: 25000, totalMinor: 25000, transferMinor: 0 });
    expect(sheet?.stops.find((stop) => stop.paymentExpectation === '')).toMatchObject({
      prepaid: true,
      totalMinor: 0,
    });
    // En Rutas, el desglose entero.
    expect(await service.routeProgress(route!.id)).toMatchObject({
      cashMinor: 25000,
      totalMinor: 55000,
      transferMinor: 30000,
      transferPaidMinor: 0,
      transferUnpaidMinor: 30000,
    });

    // Tildada como cobrada en Pedidos, la transferencia pasa a cobradas.
    await client.exec(`update orders set paid_at = now() where id = '${ORDER_B}'`);
    expect(await service.routeProgress(route!.id)).toMatchObject({
      transferPaidMinor: 30000,
      transferUnpaidMinor: 0,
    });
  });

  it('generar uno nuevo da de baja el anterior', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    await service.publishRoute(route!.id, CONTEXT);
    const primero = await service.issueRouteLink(route!.id, 24, CONTEXT);

    await service.issueRouteLink(route!.id, 24, CONTEXT);

    // Dos enlaces vivos de la misma ruta es alguien repartiendo con una hoja que ya no vale.
    expect(await service.routeSheetByToken(primero.token)).toBeNull();
  });

  it('un enlace dado de baja deja de abrir', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    await service.publishRoute(route!.id, CONTEXT);
    const { token } = await service.issueRouteLink(route!.id, 24, CONTEXT);

    await service.revokeRouteLink(route!.id, CONTEXT);

    expect(await service.routeSheetByToken(token)).toBeNull();
  });

  it('confirmar entrega y cobro mueve el pedido y deja la plata para rendir', async () => {
    const { db, service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    await service.publishRoute(route!.id, CONTEXT);
    const { token } = await service.issueRouteLink(route!.id, 24, CONTEXT);
    const sheet = await service.routeSheetByToken(token);
    const parada = sheet!.stops[0]!;

    await service.confirmStopByToken(token, parada.id, { collected: true }, CONTEXT);

    const [order] = await db
      .select({ status: schema.orders.status })
      .from(schema.orders)
      .where(eq(schema.orders.id, parada.publicNumber === 'CIP-00001' ? ORDER_A : ORDER_B));
    expect(order?.status).toBe('DELIVERED');

    const cobranzas = await db.select().from(schema.cashCollections);
    expect(cobranzas).toHaveLength(1);
    // La cobranza es de la ruta y no de un usuario: no hay usuario.
    expect(cobranzas[0]?.collectedByUserId).toBeNull();
    expect(cobranzas[0]?.deliveryRouteId).toBe(route!.id);

    const despues = await service.routeSheetByToken(token);
    expect(despues?.deliveredCount).toBe(1);
    expect(despues?.collectedMinor).toBe(parada.totalMinor);
  });

  it('no confirma dos veces la misma parada', async () => {
    const { service } = await seededService();
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    await service.publishRoute(route!.id, CONTEXT);
    const { token } = await service.issueRouteLink(route!.id, 24, CONTEXT);
    const sheet = await service.routeSheetByToken(token);
    const parada = sheet!.stops[0]!;
    await service.confirmStopByToken(token, parada.id, { collected: false }, CONTEXT);

    await expect(
      service.confirmStopByToken(token, parada.id, { collected: true }, CONTEXT),
    ).rejects.toThrow(/ya está confirmada/i);
  });
});

describe('ventanas horarias', () => {
  /*
   * La ventana se carga en la ficha del cliente y se veía sólo en el minisitio del repartidor.
   * Quien arma la hoja no la tenía, que es justo quien decide el orden: sin eso, el optimizador
   * pone la parada donde le queda cerca y alguien golpea una puerta cerrada.
   */
  it('llega a la ruta que arma el operador, no sólo al minisitio', async () => {
    const { client, service } = await seededService();
    await client.exec(
      `update customer_addresses set delivery_window = 'después de las 18' where id = '${ADDRESS_A}';`,
    );

    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);

    const conVentana = route!.stops.find((stop) => stop.deliveryWindow !== null);
    expect(conVentana?.deliveryWindow).toBe('después de las 18');
    // La otra parada no tiene: una ventana inventada es peor que ninguna.
    expect(route!.stops.filter((stop) => stop.deliveryWindow === null)).toHaveLength(1);
  });

  it('sigue llegando al minisitio del repartidor', async () => {
    const { client, service } = await seededService();
    await client.exec(
      `update customer_addresses set delivery_window = 'de 12 a 14' where id = '${ADDRESS_A}';`,
    );
    const route = await service.createRoute(SITE, '2026-08-26', undefined, CONTEXT);
    await service.publishRoute(route!.id, CONTEXT);
    const { token } = await service.issueRouteLink(route!.id, 24, CONTEXT);

    const sheet = await service.routeSheetByToken(token);

    expect(sheet!.stops.some((stop) => stop.deliveryWindow === 'de 12 a 14')).toBe(true);
  });
});
