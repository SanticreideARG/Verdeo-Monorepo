import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, describe, expect, it } from 'vitest';

import type { Database } from './index.js';
import { PostgresGeographyService } from './repositories/postgres-geography-service.js';
import * as schema from './schema/index.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

let close: (() => Promise<void>) | null = null;
afterEach(async () => {
  await close?.();
  close = null;
});

const USER = 'c0000000-0000-4000-8000-000000000001';
const VALLE = 'a0000000-0000-4000-8000-000000000001';
const CORDOBA = 'a0000000-0000-4000-8000-000000000002';
const contexto = { actorUserId: USER, correlationId: 'c', requestId: 'r', source: 'test' };

async function base() {
  const client = new PGlite();
  await client.waitReady;
  close = () => client.close();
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
  await client.exec(`
    insert into users (id, display_name) values ('${USER}', 'Operadora');
    insert into operating_sites (id, slug, display_name, order_prefix) values
      ('${VALLE}', 'test-valle', 'Valle', 'TVAL'),
      ('${CORDOBA}', 'test-cordoba', 'Cordoba', 'TCBA');
  `);
  return new PostgresGeographyService(drizzle(client, { schema }) as unknown as Database);
}

describe('Las ciudades de una persona (2026-12-08)', () => {
  it('sin ciudades, el alcance queda vacío; con ciudades, ve sólo esas y entra con la elegida', async () => {
    const geography = await base();
    expect(await geography.resolveScope(USER, false)).toMatchObject({
      canSelectGlobal: false,
      defaultSiteId: null,
      sites: [],
    });

    await geography.setUserSites(USER, [VALLE, CORDOBA], CORDOBA, contexto);

    const scope = await geography.resolveScope(USER, false);
    expect(scope.sites.map((site) => site.id).sort()).toEqual([VALLE, CORDOBA].sort());
    expect(scope.defaultSiteId).toBe(CORDOBA);
    const assigned = await geography.listUserSites(USER);
    expect(assigned.defaultSiteId).toBe(CORDOBA);
    expect([...assigned.operatingSiteIds].sort()).toEqual([VALLE, CORDOBA].sort());
  });

  it('reemplaza: sacar una ciudad la saca, y sin principal elegida entra con la primera', async () => {
    const geography = await base();
    await geography.setUserSites(USER, [VALLE, CORDOBA], CORDOBA, contexto);
    await geography.setUserSites(USER, [VALLE], CORDOBA, contexto);

    expect(await geography.listUserSites(USER)).toEqual({
      defaultSiteId: VALLE,
      operatingSiteIds: [VALLE],
    });
  });

  it('una ciudad que no existe no se asigna', async () => {
    const geography = await base();
    await expect(
      geography.setUserSites(USER, ['a0000000-0000-4000-8000-00000000ffff'], null, contexto),
    ).rejects.toThrow();
    expect((await geography.listUserSites(USER)).operatingSiteIds).toEqual([]);
  });
});
