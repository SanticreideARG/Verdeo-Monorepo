import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import { AuditService, type JsonValue } from '@verdeo/audit';

import type { Database } from '../index.js';
import {
  geographicZones,
  operatingSiteOrderCounters,
  operatingSites,
  userOperatingSites,
} from '../schema/index.js';
import { PostgresAuditSink } from './postgres-audit-sink.js';

export interface GeographyContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

export interface OperatingSiteInput {
  active: boolean;
  coverImageUrl?: string | undefined;
  displayName: string;
  orderPrefix: string;
  publicEmail?: string | undefined;
  publicPhone?: string | undefined;
  publicWhatsapp?: string | undefined;
  slug: string;
  sortOrder: number;
  timezone: string;
}

export interface OperatingSiteUpdateInput {
  active?: boolean | undefined;
  coverImageUrl?: string | null | undefined;
  displayName?: string | undefined;
  orderPrefix?: string | undefined;
  publicEmail?: string | null | undefined;
  publicPhone?: string | null | undefined;
  publicWhatsapp?: string | null | undefined;
  slug?: string | undefined;
  sortOrder?: number | undefined;
  timezone?: string | undefined;
}

export interface GeographicZoneInput {
  active: boolean;
  coverImageUrl?: string | undefined;
  coverageDescription?: string | undefined;
  displayName: string;
  managerName?: string | undefined;
  operatingSiteId: string;
  publicPhoneOverride?: string | undefined;
  publicWhatsappOverride?: string | undefined;
  slug: string;
  sortOrder: number;
}

export interface GeographicZoneUpdateInput {
  active?: boolean | undefined;
  coverImageUrl?: string | null | undefined;
  coverageDescription?: string | null | undefined;
  displayName?: string | undefined;
  managerName?: string | null | undefined;
  publicPhoneOverride?: string | null | undefined;
  publicWhatsappOverride?: string | null | undefined;
  /** Vacío o null: se ve el nombre completo. */
  shortName?: string | null | undefined;
  slug?: string | undefined;
  sortOrder?: number | undefined;
}

export class OperatingSiteNotFoundError extends Error {
  public constructor() {
    super('La operación indicada no existe.');
    this.name = 'OperatingSiteNotFoundError';
  }
}

export class GeographicZoneNotFoundError extends Error {
  public constructor() {
    super('La zona indicada no existe.');
    this.name = 'GeographicZoneNotFoundError';
  }
}

export class GeographyConflictError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'GeographyConflictError';
  }
}

const siteColumns = {
  active: operatingSites.active,
  coverImageUrl: operatingSites.coverImageUrl,
  createdAt: operatingSites.createdAt,
  displayName: operatingSites.displayName,
  id: operatingSites.id,
  orderPrefix: operatingSites.orderPrefix,
  publicEmail: operatingSites.publicEmail,
  publicPhone: operatingSites.publicPhone,
  publicWhatsapp: operatingSites.publicWhatsapp,
  slug: operatingSites.slug,
  sortOrder: operatingSites.sortOrder,
  timezone: operatingSites.timezone,
  updatedAt: operatingSites.updatedAt,
};

const scopeSiteColumns = {
  active: operatingSites.active,
  displayName: operatingSites.displayName,
  id: operatingSites.id,
  orderPrefix: operatingSites.orderPrefix,
  slug: operatingSites.slug,
  timezone: operatingSites.timezone,
};

const zoneColumns = {
  active: geographicZones.active,
  coverImageUrl: geographicZones.coverImageUrl,
  coverageDescription: geographicZones.coverageDescription,
  createdAt: geographicZones.createdAt,
  displayName: geographicZones.displayName,
  id: geographicZones.id,
  managerName: geographicZones.managerName,
  operatingSiteId: geographicZones.operatingSiteId,
  publicPhoneOverride: geographicZones.publicPhoneOverride,
  publicWhatsappOverride: geographicZones.publicWhatsappOverride,
  shortName: geographicZones.shortName,
  slug: geographicZones.slug,
  sortOrder: geographicZones.sortOrder,
  updatedAt: geographicZones.updatedAt,
};

// Audit payloads carry business fields only. Timestamps and surrogate keys stay out of the diff.
function siteAuditFields(row: {
  active: boolean;
  displayName: string;
  orderPrefix: string;
  slug: string;
  sortOrder: number;
  timezone: string;
}): JsonValue {
  return {
    active: row.active,
    displayName: row.displayName,
    orderPrefix: row.orderPrefix,
    slug: row.slug,
    sortOrder: row.sortOrder,
    timezone: row.timezone,
  };
}

function zoneAuditFields(row: {
  active: boolean;
  displayName: string;
  operatingSiteId: string;
  shortName: string | null;
  slug: string;
  sortOrder: number;
}): JsonValue {
  return {
    active: row.active,
    displayName: row.displayName,
    operatingSiteId: row.operatingSiteId,
    shortName: row.shortName,
    slug: row.slug,
    sortOrder: row.sortOrder,
  };
}

// Postgres reports the offended constraint; the operator needs the business meaning, not the index name.
function translateConstraintViolation(error: unknown): never {
  const constraint =
    typeof error === 'object' && error !== null && 'constraint' in error
      ? String((error as { constraint?: unknown }).constraint)
      : '';

  if (constraint === 'operating_sites_slug_unique')
    throw new GeographyConflictError('Ya existe una operación con ese identificador.');
  if (constraint === 'operating_sites_order_prefix_unique')
    throw new GeographyConflictError('Ya existe una operación con ese prefijo de pedidos.');
  if (constraint === 'geographic_zones_site_slug_unique')
    throw new GeographyConflictError('Ya existe una zona con ese identificador en la operación.');

  throw error;
}

export class PostgresGeographyService {
  public constructor(private readonly database: Database) {}

  public async listSites() {
    const rows = await this.database
      .select({
        ...siteColumns,
        /*
         * Con los nombres de tabla escritos: dentro de la subconsulta, una columna sin tabla ("id")
         * se resolvía contra la zona y no contra la operación, así que todas decían "0 zonas".
         */
        zoneCount: sql<number>`(
          select count(*)::int from geographic_zones gz
          where gz.operating_site_id = "operating_sites"."id"
        )`,
      })
      .from(operatingSites)
      .orderBy(asc(operatingSites.sortOrder), asc(operatingSites.displayName));

    return rows;
  }

  // Scope resolution. The membership table is the authority over what a session may select;
  // the client's stored preference is never trusted (ADR-031).
  /**
   * Las ciudades asignadas a una persona (2026-12-08), para editarlas en Usuarios. Antes sólo se
   * elegía una al crear la cuenta y no había cómo cambiarla: las cuentas de operador sin ciudad
   * quedaban sin selector y sin manera de arreglarlo desde la pantalla.
   */
  public async listUserSites(userId: string) {
    const rows = await this.database
      .select({
        defaultSite: userOperatingSites.defaultSite,
        operatingSiteId: userOperatingSites.operatingSiteId,
      })
      .from(userOperatingSites)
      .where(and(eq(userOperatingSites.userId, userId), eq(userOperatingSites.active, true)));
    return {
      defaultSiteId:
        rows.find((row) => row.defaultSite)?.operatingSiteId ?? rows[0]?.operatingSiteId ?? null,
      operatingSiteIds: rows.map((row) => row.operatingSiteId),
    };
  }

  /**
   * Reemplaza las ciudades de una persona. La principal (con la que entra) es `defaultSiteId` si
   * está entre las elegidas; si no, la primera. Queda en la auditoría con el antes y el después.
   */
  public async setUserSites(
    userId: string,
    operatingSiteIds: readonly string[],
    defaultSiteId: string | null,
    context: GeographyContext,
  ) {
    const unique = [...new Set(operatingSiteIds)];
    return this.database.transaction(async (transaction) => {
      if (unique.length > 0) {
        const found = await transaction
          .select({ id: operatingSites.id })
          .from(operatingSites)
          .where(inArray(operatingSites.id, unique));
        if (found.length !== unique.length) throw new OperatingSiteNotFoundError();
      }
      const before = await transaction
        .select({ operatingSiteId: userOperatingSites.operatingSiteId })
        .from(userOperatingSites)
        .where(and(eq(userOperatingSites.userId, userId), eq(userOperatingSites.active, true)));
      await transaction.delete(userOperatingSites).where(eq(userOperatingSites.userId, userId));
      const principal = defaultSiteId && unique.includes(defaultSiteId) ? defaultSiteId : unique[0];
      if (unique.length > 0) {
        await transaction.insert(userOperatingSites).values(
          unique.map((operatingSiteId) => ({
            active: true,
            assignedByUserId: context.actorUserId ?? null,
            defaultSite: operatingSiteId === principal,
            operatingSiteId,
            userId,
          })),
        );
      }
      await new AuditService(new PostgresAuditSink(transaction)).record({
        action: 'user.sites_updated',
        actor: context.actorUserId
          ? { type: 'user', userId: context.actorUserId }
          : { type: 'system' },
        after: { defaultSiteId: principal ?? null, operatingSiteIds: unique },
        before: { operatingSiteIds: before.map((row) => row.operatingSiteId) },
        correlationId: context.correlationId,
        entityId: userId,
        entityType: 'user',
        requestId: context.requestId,
        source: context.source,
      });
      return { defaultSiteId: principal ?? null, operatingSiteIds: unique };
    });
  }

  public async resolveScope(userId: string, canAccessAllSites: boolean) {
    if (canAccessAllSites) {
      const sites = await this.database
        .select(scopeSiteColumns)
        .from(operatingSites)
        .where(eq(operatingSites.active, true))
        .orderBy(asc(operatingSites.sortOrder), asc(operatingSites.displayName));

      return { canSelectGlobal: true, defaultSiteId: sites[0]?.id ?? null, sites };
    }

    const rows = await this.database
      .select({ ...scopeSiteColumns, defaultSite: userOperatingSites.defaultSite })
      .from(userOperatingSites)
      .innerJoin(operatingSites, eq(operatingSites.id, userOperatingSites.operatingSiteId))
      .where(
        and(
          eq(userOperatingSites.userId, userId),
          eq(userOperatingSites.active, true),
          eq(operatingSites.active, true),
        ),
      )
      .orderBy(asc(operatingSites.sortOrder), asc(operatingSites.displayName));

    const preferred = rows.find((row) => row.defaultSite) ?? rows[0];

    return {
      canSelectGlobal: false,
      defaultSiteId: preferred?.id ?? null,
      sites: rows.map((row) => ({
        active: row.active,
        displayName: row.displayName,
        id: row.id,
        orderPrefix: row.orderPrefix,
        slug: row.slug,
        timezone: row.timezone,
      })),
    };
  }

  // Active zones for the current scope. Any staff session that can attach an address needs these,
  // so it is not gated behind the site administration permission; zones carry no PII.
  public async listActiveZones(operatingSiteId: string | null) {
    return this.database
      .select(zoneColumns)
      .from(geographicZones)
      .where(
        and(
          eq(geographicZones.active, true),
          ...(operatingSiteId ? [eq(geographicZones.operatingSiteId, operatingSiteId)] : []),
        ),
      )
      .orderBy(asc(geographicZones.sortOrder), asc(geographicZones.displayName));
  }

  public async listZones(operatingSiteId: string) {
    const [site] = await this.database
      .select({ id: operatingSites.id })
      .from(operatingSites)
      .where(eq(operatingSites.id, operatingSiteId))
      .limit(1);

    if (!site) throw new OperatingSiteNotFoundError();

    return this.database
      .select(zoneColumns)
      .from(geographicZones)
      .where(eq(geographicZones.operatingSiteId, operatingSiteId))
      .orderBy(asc(geographicZones.sortOrder), asc(geographicZones.displayName));
  }

  public async createSite(input: OperatingSiteInput, context: GeographyContext) {
    return this.database.transaction(async (transaction) => {
      const [created] = await transaction
        .insert(operatingSites)
        .values({
          active: input.active,
          coverImageUrl: input.coverImageUrl ?? null,
          displayName: input.displayName,
          orderPrefix: input.orderPrefix,
          publicEmail: input.publicEmail ?? null,
          publicPhone: input.publicPhone ?? null,
          publicWhatsapp: input.publicWhatsapp ?? null,
          slug: input.slug,
          sortOrder: input.sortOrder,
          timezone: input.timezone,
        })
        .returning(siteColumns)
        .catch(translateConstraintViolation);

      if (!created) throw new Error('Operating site insert returned no row');

      await new AuditService(new PostgresAuditSink(transaction)).record({
        action: 'operating_site.created',
        actor: context.actorUserId
          ? { type: 'user', userId: context.actorUserId }
          : { type: 'system' },
        after: siteAuditFields(created),
        correlationId: context.correlationId,
        entityId: created.id,
        entityType: 'operating_site',
        requestId: context.requestId,
        source: context.source,
      });

      return { ...created, zoneCount: 0 };
    });
  }

  public async updateSite(id: string, input: OperatingSiteUpdateInput, context: GeographyContext) {
    return this.database.transaction(async (transaction) => {
      const [before] = await transaction
        .select(siteColumns)
        .from(operatingSites)
        .where(eq(operatingSites.id, id))
        .for('update')
        .limit(1);

      if (!before) throw new OperatingSiteNotFoundError();

      // The prefix becomes part of already communicated order numbers, so it freezes once the
      // operation has emitted any. The counter is introduced by GEO-3 and starts at zero.
      if (input.orderPrefix !== undefined && input.orderPrefix !== before.orderPrefix) {
        const emitted = await transaction
          .select({ lastOrderNumber: operatingSiteOrderCounters.lastOrderNumber })
          .from(operatingSiteOrderCounters)
          .where(eq(operatingSiteOrderCounters.operatingSiteId, id))
          .limit(1);

        if ((emitted[0]?.lastOrderNumber ?? 0) > 0)
          throw new GeographyConflictError(
            'No se puede cambiar el prefijo: la operación ya emitió pedidos con el prefijo actual.',
          );
      }

      const [updated] = await transaction
        .update(operatingSites)
        .set({
          ...(input.active === undefined ? {} : { active: input.active }),
          ...(input.coverImageUrl === undefined ? {} : { coverImageUrl: input.coverImageUrl }),
          ...(input.displayName === undefined ? {} : { displayName: input.displayName }),
          ...(input.orderPrefix === undefined ? {} : { orderPrefix: input.orderPrefix }),
          ...(input.publicEmail === undefined ? {} : { publicEmail: input.publicEmail }),
          ...(input.publicPhone === undefined ? {} : { publicPhone: input.publicPhone }),
          ...(input.publicWhatsapp === undefined ? {} : { publicWhatsapp: input.publicWhatsapp }),
          ...(input.slug === undefined ? {} : { slug: input.slug }),
          ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
          ...(input.timezone === undefined ? {} : { timezone: input.timezone }),
          updatedAt: new Date(),
        })
        .where(eq(operatingSites.id, id))
        .returning(siteColumns)
        .catch(translateConstraintViolation);

      if (!updated) throw new OperatingSiteNotFoundError();

      await new AuditService(new PostgresAuditSink(transaction)).record({
        action: 'operating_site.updated',
        actor: context.actorUserId
          ? { type: 'user', userId: context.actorUserId }
          : { type: 'system' },
        after: siteAuditFields(updated),
        before: siteAuditFields(before),
        correlationId: context.correlationId,
        entityId: id,
        entityType: 'operating_site',
        requestId: context.requestId,
        source: context.source,
      });

      const counted = await transaction
        .select({ zoneCount: sql<number>`count(*)::int` })
        .from(geographicZones)
        .where(eq(geographicZones.operatingSiteId, id));

      return { ...updated, zoneCount: counted[0]?.zoneCount ?? 0 };
    });
  }

  public async createZone(input: GeographicZoneInput, context: GeographyContext) {
    return this.database.transaction(async (transaction) => {
      const [site] = await transaction
        .select({ id: operatingSites.id })
        .from(operatingSites)
        .where(eq(operatingSites.id, input.operatingSiteId))
        .limit(1);

      if (!site) throw new OperatingSiteNotFoundError();

      const [created] = await transaction
        .insert(geographicZones)
        .values({
          active: input.active,
          coverImageUrl: input.coverImageUrl ?? null,
          coverageDescription: input.coverageDescription ?? null,
          displayName: input.displayName,
          managerName: input.managerName ?? null,
          operatingSiteId: input.operatingSiteId,
          publicPhoneOverride: input.publicPhoneOverride ?? null,
          publicWhatsappOverride: input.publicWhatsappOverride ?? null,
          slug: input.slug,
          sortOrder: input.sortOrder,
        })
        .returning(zoneColumns)
        .catch(translateConstraintViolation);

      if (!created) throw new Error('Geographic zone insert returned no row');

      await new AuditService(new PostgresAuditSink(transaction)).record({
        action: 'geographic_zone.created',
        actor: context.actorUserId
          ? { type: 'user', userId: context.actorUserId }
          : { type: 'system' },
        after: zoneAuditFields(created),
        correlationId: context.correlationId,
        entityId: created.id,
        entityType: 'geographic_zone',
        requestId: context.requestId,
        source: context.source,
      });

      return created;
    });
  }

  public async updateZone(id: string, input: GeographicZoneUpdateInput, context: GeographyContext) {
    return this.database.transaction(async (transaction) => {
      const [before] = await transaction
        .select(zoneColumns)
        .from(geographicZones)
        .where(eq(geographicZones.id, id))
        .for('update')
        .limit(1);

      if (!before) throw new GeographicZoneNotFoundError();

      const [updated] = await transaction
        .update(geographicZones)
        .set({
          ...(input.active === undefined ? {} : { active: input.active }),
          ...(input.coverImageUrl === undefined ? {} : { coverImageUrl: input.coverImageUrl }),
          ...(input.coverageDescription === undefined
            ? {}
            : { coverageDescription: input.coverageDescription }),
          ...(input.displayName === undefined ? {} : { displayName: input.displayName }),
          ...(input.managerName === undefined ? {} : { managerName: input.managerName }),
          ...(input.publicPhoneOverride === undefined
            ? {}
            : { publicPhoneOverride: input.publicPhoneOverride }),
          ...(input.publicWhatsappOverride === undefined
            ? {}
            : { publicWhatsappOverride: input.publicWhatsappOverride }),
          ...(input.shortName === undefined
            ? {}
            : { shortName: input.shortName?.trim() ? input.shortName.trim() : null }),
          ...(input.slug === undefined ? {} : { slug: input.slug }),
          ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
          updatedAt: new Date(),
        })
        .where(eq(geographicZones.id, id))
        .returning(zoneColumns)
        .catch(translateConstraintViolation);

      if (!updated) throw new GeographicZoneNotFoundError();

      await new AuditService(new PostgresAuditSink(transaction)).record({
        action: 'geographic_zone.updated',
        actor: context.actorUserId
          ? { type: 'user', userId: context.actorUserId }
          : { type: 'system' },
        after: zoneAuditFields(updated),
        before: zoneAuditFields(before),
        correlationId: context.correlationId,
        entityId: id,
        entityType: 'geographic_zone',
        requestId: context.requestId,
        source: context.source,
      });

      return updated;
    });
  }

  /**
   * Eliminar una zona desactivada (2026-10-22: al unificar varias zonas en una). Lo que tenía atado
   * —domicilios, pedidos, la zona preferida de los clientes y los barrios— pasa a `moveToZoneId`,
   * una zona activa de la misma operación. Sin nada atado, se borra sin más.
   */
  public async deleteZone(id: string, moveToZoneId: string | undefined, context: GeographyContext) {
    return this.database.transaction(async (transaction) => {
      const [zone] = await transaction
        .select(zoneColumns)
        .from(geographicZones)
        .where(eq(geographicZones.id, id))
        .for('update')
        .limit(1);
      if (!zone) throw new GeographicZoneNotFoundError();
      if (zone.active) throw new GeographyConflictError('Desactivá la zona antes de eliminarla.');

      const count = async (query: ReturnType<typeof sql>) =>
        Number(
          ((await transaction.execute(query)) as unknown as { rows: { n: number | string }[] })
            .rows[0]?.n ?? 0,
        );
      const addresses = await count(
        sql`select count(*)::int as n from customer_addresses where geographic_zone_id = ${id}`,
      );
      const orderCount = await count(
        sql`select count(*)::int as n from orders where geographic_zone_id = ${id}`,
      );
      const preferred = await count(
        sql`select count(*)::int as n from customer_operating_sites where preferred_zone_id = ${id}`,
      );

      let target: { id: string } | undefined;
      if (addresses + orderCount + preferred > 0) {
        if (!moveToZoneId)
          throw new GeographyConflictError(
            `La zona tiene ${String(addresses)} domicilios y ${String(orderCount)} pedidos: elegí a qué zona pasarlos.`,
          );
        [target] = await transaction
          .select({ id: geographicZones.id })
          .from(geographicZones)
          .where(
            and(
              eq(geographicZones.id, moveToZoneId),
              eq(geographicZones.operatingSiteId, zone.operatingSiteId),
              eq(geographicZones.active, true),
            ),
          )
          .limit(1);
        if (!target || target.id === id)
          throw new GeographyConflictError(
            'Elegí una zona activa de la misma operación para pasarle lo que tenía.',
          );
        const to = target.id;
        await transaction.execute(
          sql`update customer_addresses set geographic_zone_id = ${to}, updated_at = now() where geographic_zone_id = ${id}`,
        );
        await transaction.execute(
          sql`update orders set geographic_zone_id = ${to}, updated_at = now() where geographic_zone_id = ${id}`,
        );
        await transaction.execute(
          sql`update customer_operating_sites set preferred_zone_id = ${to}, updated_at = now() where preferred_zone_id = ${id}`,
        );
        // Los barrios: si la otra zona ya tiene uno con el mismo nombre, se juntan; si no, se pasan.
        await transaction.execute(
          sql`update customer_addresses a set neighborhood_id = t.id
            from neighborhoods s join neighborhoods t on t.name_key = s.name_key and t.geographic_zone_id = ${to}
            where s.geographic_zone_id = ${id} and a.neighborhood_id = s.id`,
        );
        await transaction.execute(
          sql`delete from neighborhoods s where s.geographic_zone_id = ${id}
            and exists (select 1 from neighborhoods t where t.geographic_zone_id = ${to} and t.name_key = s.name_key)`,
        );
        await transaction.execute(
          sql`update neighborhoods set geographic_zone_id = ${to} where geographic_zone_id = ${id}`,
        );
      }

      await transaction.delete(geographicZones).where(eq(geographicZones.id, id));
      await new AuditService(new PostgresAuditSink(transaction)).record({
        action: 'geographic_zone.deleted',
        actor: context.actorUserId
          ? { type: 'user', userId: context.actorUserId }
          : { type: 'system' },
        before: zoneAuditFields(zone),
        correlationId: context.correlationId,
        entityId: id,
        entityType: 'geographic_zone',
        metadata: { addresses, movedTo: target?.id ?? null, orders: orderCount, preferred },
        requestId: context.requestId,
        source: context.source,
      });
      return { movedAddresses: addresses, movedOrders: orderCount };
    });
  }
}
