import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, describe, expect, it } from 'vitest';

import type { Database } from '../index.js';
import * as schema from '../schema/index.js';
import { PostgresAccountSummaryService } from './postgres-account-summary-service.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'migrations');

let close: (() => Promise<void>) | null = null;
afterEach(async () => {
  await close?.();
  close = null;
});

async function base(): Promise<{ client: PGlite; db: Database }> {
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
  return { client, db: drizzle(client, { schema }) as unknown as Database };
}

const USER = '00000000-0000-4000-8000-0000000000a1';
const OTHER = '00000000-0000-4000-8000-0000000000a2';
const ROLE = '00000000-0000-4000-8000-0000000000b1';
const CONVERSATION = '00000000-0000-4000-8000-0000000000c1';

describe('Mi perfil: el resumen de la cuenta (2026-12-05)', () => {
  it('cuenta desde cuándo, roles, formas de entrar y la actividad propia, no la ajena', async () => {
    const { client, db } = await base();
    await client.exec(`
      insert into users (id, display_name, created_at) values
        ('${USER}', 'Ana', '2026-03-01T12:00:00Z'), ('${OTHER}', 'Beto', now());
      insert into roles (id, key, name) values ('${ROLE}', 'resumen-prueba', 'Operación');
      insert into user_roles (user_id, role_id) values ('${USER}', '${ROLE}');
      insert into auth_identities (user_id, provider, provider_subject) values
        ('${USER}', 'password', 'ana@x'), ('${USER}', 'supabase', 'g-1');
      insert into audit_events (actor_type, actor_user_id, action, entity_type, entity_id, request_id, correlation_id, source, occurred_at) values
        ('user', '${USER}', 'order.created', 'order', '1', 'r', 'c', 'api', '2026-11-30T12:00:00Z'),
        ('user', '${USER}', 'order.updated', 'order', '1', 'r', 'c', 'api', '2026-06-01T12:00:00Z'),
        ('user', '${OTHER}', 'order.created', 'order', '2', 'r', 'c', 'api', '2026-11-30T12:00:00Z');
      insert into staff_conversations (id, kind, title) values ('${CONVERSATION}', 'group', 'Equipo');
      insert into staff_messages (conversation_id, author_user_id, body) values
        ('${CONVERSATION}', '${USER}', 'hola'), ('${CONVERSATION}', '${OTHER}', 'chau');
    `);

    const summary = await new PostgresAccountSummaryService(db).forUser(
      USER,
      new Date('2026-12-05T12:00:00Z'),
    );

    expect(summary).toMatchObject({
      actions: { last30Days: 1, total: 2 },
      messagesSent: 1,
      ordersCreated: 1,
      roles: ['Operación'],
      signInMethods: ['password', 'supabase'],
    });
    expect(summary?.joinedAt.toISOString()).toBe('2026-03-01T12:00:00.000Z');
    expect(summary?.firstActionAt?.toISOString()).toBe('2026-06-01T12:00:00.000Z');
    expect(summary?.lastActionAt?.toISOString()).toBe('2026-11-30T12:00:00.000Z');
  });

  it('una cuenta que no existe no tiene resumen', async () => {
    const { db } = await base();
    expect(await new PostgresAccountSummaryService(db).forUser(USER)).toBeNull();
  });
});
