import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Database } from './index.js';
import { PostgresOperationsService } from './repositories/postgres-operations-service.js';
import * as schema from './schema/index.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

/*
 * El 2026-12-14: Valle cerraba DIC 2 antes que el resto (fecha propia) y DIC 3 abría el lunes. En el
 * medio no había menú vigente para Valle: Nuevo pedido sin variedades y los correos sin importar.
 *
 * Acá: la semana vieja sigue abierta en general pero Valle ya cerró; la nueva está publicada y abre
 * mañana. Otra ciudad sin fecha propia sigue en la vieja.
 */
const VALLE = 'a0000000-0000-4000-8000-0000000000a1';
const OTRA = 'a0000000-0000-4000-8000-0000000000a2';
const VIEJA = 'd0000000-0000-4000-8000-0000000000a1';
const NUEVA = 'd0000000-0000-4000-8000-0000000000a2';
const MENU_VIEJO = 'e0000000-0000-4000-8000-0000000000a1';
const MENU_NUEVO = 'e0000000-0000-4000-8000-0000000000a2';

const seed = `
  insert into operating_sites (id, slug, display_name, order_prefix) values
    ('${VALLE}', 'valle-gap', 'Valle', 'ZVA'),
    ('${OTRA}', 'otra-gap', 'Otra', 'ZOT');
  insert into sales_cycles (id, alias, open_at, partial_kitchen_cutoff_at, close_at) values
    ('${VIEJA}', 'DIC 2', now() - interval '6 days', now() + interval '1 hour', now() + interval '2 hours'),
    ('${NUEVA}', 'DIC 3', now() + interval '1 day', now() + interval '6 days', now() + interval '7 days');
  insert into weekly_menus (id, sales_cycle_id, status) values
    ('${MENU_VIEJO}', '${VIEJA}', 'PUBLISHED'),
    ('${MENU_NUEVO}', '${NUEVA}', 'PUBLISHED');
  insert into sales_cycle_site_dates (sales_cycle_id, operating_site_id, close_at)
    values ('${VIEJA}', '${VALLE}', now() - interval '1 day');
`;

let client: PGlite;
let operations: PostgresOperationsService;

beforeAll(async () => {
  client = new PGlite();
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
  operations = new PostgresOperationsService(
    drizzle(client, { schema }) as unknown as Database,
    {
      key: 'test',
      resolve: () => Promise.resolve({ candidates: [], status: 'NO_MATCH' }),
    } as never,
  );
}, 60_000);

afterAll(async () => {
  await client.close();
});

describe('el menú en el que entra un pedido entre un período y otro', () => {
  it('una ciudad que ya cerró no tiene menú vigente, pero el pedido va al próximo', async () => {
    expect(await operations.currentPublishedMenu(VALLE)).toBeNull();
    const menu = (await operations.menuForOrders(VALLE)) as { id: string } | null;
    expect(menu?.id).toBe(MENU_NUEVO);
  });

  it('lo dice: cuál cerró y a cuál va', async () => {
    const notice = await operations.periodNotice(VALLE);
    expect(notice).toMatch(
      /^Valle no tiene período abierto \(DIC 2 cerró el .+\): el pedido va a DIC 3, que abre el .+\.$/,
    );
  });

  it('una ciudad con el período abierto sigue en el suyo, sin aviso', async () => {
    const menu = (await operations.menuForOrders(OTRA)) as { id: string } | null;
    expect(menu?.id).toBe(MENU_VIEJO);
    expect(await operations.periodNotice(OTRA)).toBeNull();
  });

  it('sin próximo publicado, lo dice en vez de fallar en cada variedad', async () => {
    await client.exec(`update weekly_menus set status = 'DRAFT' where id = '${MENU_NUEVO}'`);
    expect(await operations.menuForOrders(VALLE)).toBeNull();
    expect(await operations.periodNotice(VALLE)).toMatch(
      /^Valle no tiene período abierto: DIC 2 cerró el .+ y el próximo todavía no se publicó\./,
    );
    await client.exec(`update weekly_menus set status = 'PUBLISHED' where id = '${MENU_NUEVO}'`);
  });

  it('la vista previa de un correo usa el próximo y trae el aviso', async () => {
    const preview = await operations.previewOrderImport(
      [
        {
          customerName: 'Alguien',
          email: null,
          items: [{ quantityUnits: 1, size: '400', variety: 'Menú Real' }],
          phone: null,
          rowNumber: 1,
        },
      ],
      VALLE,
    );
    expect(preview.menuId).toBe(MENU_NUEVO);
    expect(preview.periodNotice).toMatch(/el pedido va a DIC 3/);
  });
});
