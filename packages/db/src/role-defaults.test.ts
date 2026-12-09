import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { initialPermissionCatalog } from '@verdeo/rbac';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, describe, expect, it } from 'vitest';

import { ROLE_DEFAULT_PERMISSIONS, applyRoleDefaults } from './role-defaults.js';
import type { Database } from './index.js';
import * as schema from './schema/index.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

let close: (() => Promise<void>) | null = null;

afterEach(async () => {
  await close?.();
  close = null;
});

/** Una base con el catálogo de permisos y los tres roles, que es lo que hay antes del seed. */
async function baseConRoles(): Promise<Database> {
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

  const db = drizzle(client, { schema }) as unknown as Database;
  await db
    .insert(schema.permissions)
    .values([...initialPermissionCatalog])
    .onConflictDoNothing();
  await db
    .insert(schema.roles)
    .values([
      { key: 'superadmin', name: 'Superadmin' },
      { key: 'operador', name: 'Operador' },
      // Se sigue sembrando para comprobar que no recibe nada.
      { key: 'repartidor', name: 'Repartidor' },
    ])
    .onConflictDoNothing();
  return db;
}

async function permisosDe(db: Database, roleKey: string): Promise<string[]> {
  const rows = await db
    .select({ key: schema.permissions.key })
    .from(schema.rolePermissions)
    .innerJoin(schema.roles, eq(schema.roles.id, schema.rolePermissions.roleId))
    .innerJoin(schema.permissions, eq(schema.permissions.id, schema.rolePermissions.permissionId))
    .where(eq(schema.roles.key, roleKey));
  return rows.map((row) => row.key).sort();
}

describe('applyRoleDefaults', () => {
  it('le da al operador lo que necesita para trabajar la semana', async () => {
    const db = await baseConRoles();

    await applyRoleDefaults(db);

    const permisos = await permisosDe(db, 'operador');
    // Esto es el agujero que salió a producción: el operador armaba rutas y registraba cobros pero
    // no podía tomar un pedido.
    expect(permisos).toContain('orders.create');
    expect(permisos).toContain('orders.confirm');
    expect(permisos).toContain('customers.create');
    expect(permisos).toEqual([...ROLE_DEFAULT_PERMISSIONS.operador!].sort());
  });

  it('el operador entra al Panel de control, pero no a Contabilidad', async () => {
    const db = await baseConRoles();

    await applyRoleDefaults(db);

    // Desde el 2026-12-08 entra al panel; adentro ve sólo lo que sus permisos alcanzan.
    expect(await permisosDe(db, 'operador')).toContain('settings.access');
    // Contabilidad (antes "Estadísticas") es de los superusuarios.
    expect(await permisosDe(db, 'operador')).not.toContain('stats.read');
    // Lo que administra el sistema sigue afuera.
    expect(await permisosDe(db, 'operador')).not.toContain('users.read');
    expect(await permisosDe(db, 'operador')).not.toContain('audit.read');
  });

  it('no inventa un rol de repartidor', async () => {
    const db = await baseConRoles();

    await applyRoleDefaults(db);

    // El reparto se hace con el enlace de la ruta, no con una cuenta. Un rol vacío que nadie usa es
    // un rol que alguien termina asignando "por las dudas".
    expect(await permisosDe(db, 'repartidor')).toEqual([]);
    expect(Object.keys(ROLE_DEFAULT_PERMISSIONS)).toEqual(['operador']);
  });

  it('no toca al superadmin ni le inventa una lista', async () => {
    const db = await baseConRoles();

    await applyRoleDefaults(db);

    expect(await permisosDe(db, 'superadmin')).toEqual([]);
  });

  it('es idempotente y no quita un permiso concedido a mano', async () => {
    const db = await baseConRoles();
    const [operador] = await db
      .select({ id: schema.roles.id })
      .from(schema.roles)
      .where(eq(schema.roles.key, 'operador'))
      .limit(1);
    const [extra] = await db
      .select({ id: schema.permissions.id })
      .from(schema.permissions)
      .where(eq(schema.permissions.key, 'audit.read'))
      .limit(1);
    await db
      .insert(schema.rolePermissions)
      .values({ permissionId: extra!.id, roleId: operador!.id });

    const primera = await applyRoleDefaults(db);
    const segunda = await applyRoleDefaults(db);

    expect(primera.operador).toBeGreaterThan(0);
    expect(segunda).toEqual({ operador: 0 });
    // La concesión a mano es una decisión de la operación; correr esto no la revierte.
    expect(await permisosDe(db, 'operador')).toContain('audit.read');
  });
});

/*
 * 0091 (2026-12-08): en producción los permisos se conceden a mano, así que la migración deja
 * Contabilidad sólo al superadmin aunque a otro rol se le haya dado, y abre el panel al operador.
 */
describe('migración 0091: Contabilidad y Panel de control', () => {
  it('saca Contabilidad a todo rol que no es superadmin y le da el panel al operador', async () => {
    const db = await baseConRoles();
    const [stats] = await db
      .select({ id: schema.permissions.id })
      .from(schema.permissions)
      .where(eq(schema.permissions.key, 'stats.read'));
    for (const key of ['superadmin', 'operador']) {
      const [role] = await db
        .select({ id: schema.roles.id })
        .from(schema.roles)
        .where(eq(schema.roles.key, key));
      await db.insert(schema.rolePermissions).values({ permissionId: stats!.id, roleId: role!.id });
    }

    const file = readFileSync(
      join(migrationsFolder, '0091_contabilidad_y_panel_operador.sql'),
      'utf8',
    );
    for (const statement of file.split('--> statement-breakpoint')) {
      await db.execute(sql.raw(statement));
    }

    expect(await permisosDe(db, 'superadmin')).toContain('stats.read');
    expect(await permisosDe(db, 'operador')).not.toContain('stats.read');
    expect(await permisosDe(db, 'operador')).toContain('settings.access');
  });
});
