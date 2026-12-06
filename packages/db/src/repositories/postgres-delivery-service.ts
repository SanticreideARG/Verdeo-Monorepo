import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  ne,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';

import { AuditService } from '@verdeo/audit';
import { createAccessToken, hashAccessToken } from '@verdeo/auth';
import { deliveryDetail } from '@verdeo/orders';
import type { RouteOptimizer } from '@verdeo/routing';

import type { Database } from '../index.js';
import {
  accessTokens,
  cancellationReasons,
  cashCollections,
  customerAddresses,
  customers,
  deliveryRoutes,
  deliveryRuns,
  geographicZones,
  deliveryStops,
  messageTemplates,
  neighborhoods,
  operatingSites,
  orderItems,
  orderPaymentParts,
  orderStatusHistory,
  orders,
  paymentMethods,
  siteDeliverySettings,
  productFamilies,
  productVariants,
  payments,
  users,
} from '../schema/index.js';
import { zoneLabelSql } from './zone-label-sql.js';
import {
  splitCashMethods,
  splitCashMinor,
  splitTransferPaid,
  syncPaidFromParts,
} from './payment-parts.js';
import { PostgresAuditSink } from './postgres-audit-sink.js';
import type { MessagingContext } from './postgres-messaging-service.js';

type DatabaseTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export interface DeliveryContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

export class DeliveryNotFoundError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'DeliveryNotFoundError';
  }
}

export class DeliveryConflictError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'DeliveryConflictError';
  }
}

type StopStatus = 'pending' | 'en_route' | 'at_address' | 'delivered' | 'skipped';

/**
 * Qué estados de un pedido pueden entrar en una hoja de ruta.
 *
 * CONFIRMED es un pedido en firme. READY ya no se usa (2026-11-09); queda hasta que no haya ninguno.
 * Un borrador todavía no está vendido, un cancelado no se reparte y un entregado ya salió.
 */
const ROUTABLE_STATUSES = ['CONFIRMED', 'READY'] as const;

/** Una zona, varias o ninguna (la ciudad entera), como lista. */
function zoneList(zones: string | readonly string[] | undefined): string[] {
  if (!zones) return [];
  return typeof zones === 'string' ? [zones] : [...new Set(zones)];
}

/** El origen de la ciudad, si lo tiene: desde ahí arranca el recorrido. */
function siteOrigin(site: {
  originLatitude: string | null;
  originLongitude: string | null;
}): { latitude: number; longitude: number } | null {
  return site.originLatitude !== null && site.originLongitude !== null
    ? { latitude: Number(site.originLatitude), longitude: Number(site.originLongitude) }
    : null;
}

/**
 * Repartir pedidos en N hojas por cercanía, sin partir un barrio.
 *
 * Barrido: cada pedido tiene un ángulo alrededor del origen (o del centro de los pedidos, si la
 * ciudad no tiene origen); los barrios se ordenan por el ángulo promedio de sus pedidos y se van
 * llenando las hojas en ese orden hasta su parte del total. Un barrio que no entra entero en lo
 * que le queda a una hoja se parte. Es lo que haría alguien con el mapa: cortar la ciudad en
 * porciones como una torta.
 */
export function splitByProximity<
  T extends { latitude: string; longitude: string; neighborhood: string | null },
>(
  orders: readonly T[],
  count: number,
  origin: { latitude: number; longitude: number } | null,
): T[][] {
  const hojas = Math.max(1, Math.min(count, orders.length));
  const centro = origin ?? {
    latitude: orders.reduce((sum, order) => sum + Number(order.latitude), 0) / orders.length,
    longitude: orders.reduce((sum, order) => sum + Number(order.longitude), 0) / orders.length,
  };
  const angulo = (order: T) =>
    Math.atan2(
      Number(order.latitude) - centro.latitude,
      Number(order.longitude) - centro.longitude,
    );
  const barrios = new Map<string, T[]>();
  for (const order of orders) {
    const clave = order.neighborhood ?? `sin-barrio:${String(angulo(order))}`;
    barrios.set(clave, [...(barrios.get(clave) ?? []), order]);
  }
  const ordenados = [...barrios.values()]
    .map((grupo) => ({
      angulo: grupo.reduce((sum, order) => sum + angulo(order), 0) / grupo.length,
      grupo: [...grupo].sort((a, b) => angulo(a) - angulo(b)),
    }))
    .sort((a, b) => a.angulo - b.angulo)
    .flatMap(({ grupo }) => grupo);
  const tamaño = Math.ceil(ordenados.length / hojas);
  const resultado: T[][] = [];
  for (let index = 0; index < ordenados.length; index += tamaño) {
    resultado.push(ordenados.slice(index, index + tamaño));
  }
  return resultado;
}

// Also the messageTemplates.actionKey an operator configures a template against — kept as a type
// rather than a lookup table since the trigger name already IS the action key.
export const TRIGGER_ACTIONS = ['ON_MY_WAY', 'AT_ADDRESS', 'DELIVERED_THANKS'] as const;
export type TriggerAction = (typeof TRIGGER_ACTIONS)[number];

export interface MessagingSender {
  sendToCustomer(
    customerId: string,
    preferredSiteId: string | null,
    body: string,
    context: MessagingContext,
  ): Promise<{ reason?: string; sent: boolean }>;
}

/**
 * Fase 8 skeleton (DELIVERY_AND_ROUTES.md). Sequencing goes through `RouteOptimizer` (see
 * `@verdeo/routing`) — this class never computes distances itself, only feeds the optimizer the
 * geocoded stops for a day and persists whatever order it returns. Messaging is injected the same
 * way: this class decides *which* template a trigger maps to, `PostgresMessagingService` decides
 * *how* to deliver it — neither needs to know the other's internals.
 */
export class PostgresDeliveryService {
  public constructor(
    private readonly database: Database,
    private readonly optimizer: RouteOptimizer,
    private readonly messaging: MessagingSender,
  ) {}

  /**
   * Propone una ruta con todo pedido listo para salir ese día en esa operación: geocodificado y que
   * no esté ya en otra ruta activa. "Puede existir pedido sin delivery como excepción": un pedido
   * sin coordenadas queda afuera —lo maneja un operador a mano— y no bloquea nada.
   *
   * Entran los CONFIRMED y los READY, y lo segundo importa más de lo que parece. READY significa que
   * cocina ya lo produjo: es justamente el pedido que hay que repartir. Tomando sólo CONFIRMED,
   * marcar los pedidos listos por zona —que es como trabaja cocina— los sacaba del pozo de ruteo, y
   * la ciudad entera se volvía irruteable sin que nada lo dijera. Fue exactamente lo que pasó con
   * los veintiséis pedidos de Neuquén.
   */
  public async createRoute(
    operatingSiteId: string,
    deliveryDate: string,
    label: string | undefined,
    context: DeliveryContext,
    /*
     * Acotar la hoja a una zona.
     *
     * Sin esto se arma con la ciudad entera. Una ciudad con varias zonas reparte por zona —es como
     * sale el repartidor—, así que una hoja por zona es una hoja que se puede seguir; una sola con
     * todas las paradas mezcladas obliga a cruzar la ciudad de ida y vuelta.
     */
    geographicZoneId?: string | readonly string[],
  ) {
    // Una o varias zonas (2026-11-05): Neuquén y Plottier salen en la misma hoja.
    const zoneIds = zoneList(geographicZoneId);
    return this.database.transaction(async (transaction) => {
      const [site] = await transaction
        .select({
          originLatitude: operatingSites.originLatitude,
          originLongitude: operatingSites.originLongitude,
        })
        .from(operatingSites)
        .where(eq(operatingSites.id, operatingSiteId))
        .limit(1);
      if (!site) throw new DeliveryNotFoundError('No se encontró la sede');

      const alreadyRoutedOrderIds = await transaction
        .select({ orderId: deliveryStops.orderId })
        .from(deliveryStops)
        .innerJoin(deliveryRoutes, eq(deliveryRoutes.id, deliveryStops.routeId))
        .where(inArray(deliveryRoutes.status, ['draft', 'published']));

      const candidates = await transaction
        .select({
          id: orders.id,
          latitude: customerAddresses.latitude,
          longitude: customerAddresses.longitude,
        })
        .from(orders)
        .innerJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
        .where(
          and(
            eq(orders.operatingSiteId, operatingSiteId),
            eq(orders.deliveryDate, deliveryDate),
            inArray(orders.status, ROUTABLE_STATUSES),
            // La zona se filtra por la dirección de entrega y no por el cliente: manda dónde se
            // entrega (ADR-031), que es lo mismo que decide de qué ciudad es el pedido.
            ...(zoneIds.length > 0 ? [inArray(customerAddresses.geographicZoneId, zoneIds)] : []),
            ...(alreadyRoutedOrderIds.length > 0
              ? [
                  notInArray(
                    orders.id,
                    alreadyRoutedOrderIds.map((row) => row.orderId),
                  ),
                ]
              : []),
          ),
        );
      const geocoded = candidates.filter(
        (candidate): candidate is typeof candidate & { latitude: string; longitude: string } =>
          candidate.latitude !== null && candidate.longitude !== null,
      );

      // La hoja es del reparto de siempre de ese día, si hay uno.
      const [reparto] = await transaction
        .select({ id: deliveryRuns.id })
        .from(deliveryRuns)
        .where(
          and(
            eq(deliveryRuns.operatingSiteId, operatingSiteId),
            eq(deliveryRuns.deliveryDate, deliveryDate),
            ne(deliveryRuns.status, 'cancelled'),
          ),
        )
        .orderBy(desc(deliveryRuns.isDefault))
        .limit(1);
      const route = await this.insertRouteWithStops(transaction, {
        context,
        deliveryDate,
        deliveryRunId: reparto?.id ?? null,
        geographicZoneId: zoneIds.length === 1 ? (zoneIds[0] ?? null) : null,
        geographicZoneIds: zoneIds,
        label: label ?? null,
        operatingSiteId,
        orders: geocoded,
        origin: (await this.defaultStart(transaction, operatingSiteId)) ?? siteOrigin(site),
      });

      return this.loadRouteDetail(transaction, route.id);
    });
  }

  /**
   * Una hoja con sus paradas, en el orden que propone el optimizador. La usan "Proponer ruta" y
   * "Armar las rutas" de un reparto.
   */
  private async insertRouteWithStops(
    transaction: Parameters<Parameters<Database['transaction']>[0]>[0],
    args: {
      context: DeliveryContext;
      deliveryDate: string;
      deliveryRunId: string | null;
      geographicZoneId: string | null;
      geographicZoneIds?: readonly string[];
      label: string | null;
      operatingSiteId: string;
      orders: readonly { id: string; latitude: string; longitude: string }[];
      origin: { latitude: number; longitude: number } | null;
    },
  ) {
    const [route] = await transaction
      .insert(deliveryRoutes)
      .values({
        createdByUserId: args.context.actorUserId ?? null,
        deliveryDate: args.deliveryDate,
        deliveryRunId: args.deliveryRunId,
        label: args.label,
        operatingSiteId: args.operatingSiteId,
      })
      .returning();
    if (!route) throw new Error('Route creation did not return a row');

    if (args.orders.length > 0) {
      const sequenced = this.optimizer.sequence(
        args.origin,
        args.orders.map((order) => ({
          id: order.id,
          latitude: Number(order.latitude),
          longitude: Number(order.longitude),
        })),
      );
      await transaction.insert(deliveryStops).values(
        sequenced.map((stop, index) => ({
          orderId: stop.id,
          routeId: route.id,
          sequence: index + 1,
        })),
      );
    }

    const audit = new AuditService(new PostgresAuditSink(transaction));
    await audit.record({
      action: 'delivery.route_created',
      actor: args.context.actorUserId
        ? { type: 'user', userId: args.context.actorUserId }
        : { type: 'system' },
      // La zona queda en la auditoría: la ruta no la guarda como columna, así que si no está acá
      // no hay forma de saber después por qué esa hoja tenía sólo una parte de la ciudad.
      after: {
        deliveryRunId: args.deliveryRunId,
        geographicZoneId: args.geographicZoneId,
        ...(args.geographicZoneIds && args.geographicZoneIds.length > 1
          ? { geographicZoneIds: [...args.geographicZoneIds] }
          : {}),
        stopCount: args.orders.length,
      },
      correlationId: args.context.correlationId,
      entityId: route.id,
      entityType: 'delivery_route',
      requestId: args.context.requestId,
      source: args.context.source,
    });
    return route;
  }

  /**
   * Armar las hojas de ruta de un reparto (DELIVERY_RUNS_PLAN.md, fase 3, regla 6).
   *
   * - `single`: una hoja con todo el reparto.
   * - `by_zone`: una hoja por zona: es como sale el repartidor en una ciudad con varias.
   * - `split`: N hojas (N repartidores). Se reparten por cercanía —barrido alrededor del origen
   *   de la ciudad— y sin partir un barrio, salvo que uno solo no entre en una hoja.
   *
   * Entran los pedidos del reparto confirmados o listos, con ubicación y que no estén ya en otra
   * hoja. Los que no, se cuentan aparte para decirlos.
   */
  public async createRoutesFromRun(
    runId: string,
    input: { count?: number | undefined; mode: 'by_zone' | 'single' | 'split' },
    context: DeliveryContext,
  ) {
    return this.database.transaction(async (transaction) => {
      const [run] = await transaction
        .select({
          deliveryDate: deliveryRuns.deliveryDate,
          label: deliveryRuns.label,
          operatingSiteId: deliveryRuns.operatingSiteId,
          originLatitude: operatingSites.originLatitude,
          originLongitude: operatingSites.originLongitude,
          status: deliveryRuns.status,
        })
        .from(deliveryRuns)
        .innerJoin(operatingSites, eq(operatingSites.id, deliveryRuns.operatingSiteId))
        .where(eq(deliveryRuns.id, runId))
        .limit(1);
      if (!run) throw new DeliveryNotFoundError('No se encontró el reparto');
      if (run.status === 'closed' || run.status === 'cancelled') {
        throw new DeliveryConflictError('El reparto ya está cerrado.');
      }

      const enHojas = await transaction
        .select({ orderId: deliveryStops.orderId })
        .from(deliveryStops)
        .innerJoin(deliveryRoutes, eq(deliveryRoutes.id, deliveryStops.routeId))
        .where(inArray(deliveryRoutes.status, ['draft', 'published']));
      const ocupados = new Set(enHojas.map((row) => row.orderId));

      const pedidos = await transaction
        .select({
          id: orders.id,
          latitude: customerAddresses.latitude,
          longitude: customerAddresses.longitude,
          neighborhood: neighborhoods.displayName,
          status: orders.status,
          zoneId: customerAddresses.geographicZoneId,
          zoneName: zoneLabelSql(),
        })
        .from(orders)
        .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
        .leftJoin(neighborhoods, eq(neighborhoods.id, customerAddresses.neighborhoodId))
        .leftJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
        .where(and(eq(orders.deliveryRunId, runId), ne(orders.status, 'CANCELLED')));

      const libres = pedidos.filter((pedido) => !ocupados.has(pedido.id));
      const ruteables = libres.filter(
        (pedido): pedido is typeof pedido & { latitude: string; longitude: string } =>
          (ROUTABLE_STATUSES as readonly string[]).includes(pedido.status) &&
          pedido.latitude !== null &&
          pedido.longitude !== null,
      );
      const skipped = {
        alreadyRouted: pedidos.length - libres.length,
        drafts: libres.filter((pedido) => pedido.status === 'DRAFT').length,
        unlocated: libres.filter(
          (pedido) =>
            (ROUTABLE_STATUSES as readonly string[]).includes(pedido.status) &&
            (pedido.latitude === null || pedido.longitude === null),
        ).length,
      };
      if (ruteables.length === 0) {
        throw new DeliveryConflictError(
          'No hay pedidos para armar hojas: tienen que estar confirmados, con ubicación y sin hoja.',
        );
      }

      const origin = (await this.defaultStart(transaction, run.operatingSiteId)) ?? siteOrigin(run);
      const grupos: { label: string; orders: typeof ruteables; zoneId: string | null }[] =
        input.mode === 'by_zone'
          ? [...new Set(ruteables.map((pedido) => pedido.zoneId))].map((zoneId) => {
              const deLaZona = ruteables.filter((pedido) => pedido.zoneId === zoneId);
              return {
                label: `${run.label} · ${deLaZona[0]?.zoneName ?? 'Sin zona'}`,
                orders: deLaZona,
                zoneId,
              };
            })
          : input.mode === 'split'
            ? splitByProximity(ruteables, Math.max(1, Math.min(input.count ?? 2, 20)), origin).map(
                (grupo, index, todos) => ({
                  label: `${run.label} · Hoja ${String(index + 1)} de ${String(todos.length)}`,
                  orders: grupo,
                  zoneId: null,
                }),
              )
            : [{ label: run.label, orders: ruteables, zoneId: null }];

      const rutas = [];
      for (const grupo of grupos) {
        const route = await this.insertRouteWithStops(transaction, {
          context,
          deliveryDate: String(run.deliveryDate),
          deliveryRunId: runId,
          geographicZoneId: grupo.zoneId,
          label: grupo.label,
          operatingSiteId: run.operatingSiteId,
          orders: grupo.orders,
          origin,
        });
        rutas.push({ id: route.id, label: grupo.label, stops: grupo.orders.length });
      }
      return { routes: rutas, skipped };
    });
  }

  /**
   * Qué días hay pedidos esperando una ruta, y cuántos.
   *
   * Es lo que el formulario necesita para no fallar en silencio. La fecha de entrega de un pedido
   * es la del cierre de su semana —no "mañana"—, así que un campo de fecha libre con "mañana" por
   * defecto proponía rutas para días en los que no hay nada, y el resultado era "0 paradas" sin
   * decir por qué. Ofreciendo las fechas que sí tienen pedidos, el error deja de ser posible.
   *
   * Cuenta por separado lo que se puede rutear y lo que no, porque "hay 30 pedidos y 0 paradas"
   * tiene dos causas muy distintas: sin geocodificar (hay que resolver el domicilio) o ya ruteado
   * (está en otra hoja). Sin esa distinción no hay forma de saber qué hacer al respecto.
   */
  public async routableDates(
    operatingSiteId: string,
    geographicZoneId?: string | readonly string[],
  ) {
    const zoneIds = zoneList(geographicZoneId);
    const alreadyRouted = this.database
      .select({ orderId: deliveryStops.orderId })
      .from(deliveryStops)
      .innerJoin(deliveryRoutes, eq(deliveryRoutes.id, deliveryStops.routeId))
      .where(inArray(deliveryRoutes.status, ['draft', 'published']));

    const rows = await this.database
      .select({
        deliveryDate: orders.deliveryDate,
        geocoded: sql<number>`count(*) filter (
          where ${customerAddresses.latitude} is not null
            and ${customerAddresses.longitude} is not null
            and ${orders.id} not in ${alreadyRouted}
        )`,
        routed: sql<number>`count(*) filter (where ${orders.id} in ${alreadyRouted})`,
        total: sql<number>`count(*)`,
      })
      .from(orders)
      .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
      .where(
        and(
          eq(orders.operatingSiteId, operatingSiteId),
          inArray(orders.status, ROUTABLE_STATUSES),
          ...(zoneIds.length > 0 ? [inArray(customerAddresses.geographicZoneId, zoneIds)] : []),
        ),
      )
      .groupBy(orders.deliveryDate)
      .orderBy(asc(orders.deliveryDate));

    return rows.map((row) => ({
      deliveryDate: row.deliveryDate,
      geocoded: Number(row.geocoded),
      routed: Number(row.routed),
      total: Number(row.total),
    }));
  }

  /**
   * Las hojas de una ciudad. Con `from`/`to` (2026-11-28), sólo las de esos días: la cabecera de
   * cada día en Pedidos pregunta por los días que tiene a la vista, no por el histórico entero.
   */
  public async listRoutes(operatingSiteId?: string, range: { from?: string; to?: string } = {}) {
    const rows = await this.database
      .select({
        deliveryDate: deliveryRoutes.deliveryDate,
        id: deliveryRoutes.id,
        label: deliveryRoutes.label,
        operatingSiteId: deliveryRoutes.operatingSiteId,
        publishedAt: deliveryRoutes.publishedAt,
        status: deliveryRoutes.status,
      })
      .from(deliveryRoutes)
      .where(
        and(
          operatingSiteId ? eq(deliveryRoutes.operatingSiteId, operatingSiteId) : undefined,
          range.from ? gte(deliveryRoutes.deliveryDate, range.from) : undefined,
          range.to ? lte(deliveryRoutes.deliveryDate, range.to) : undefined,
        ),
      )
      .orderBy(desc(deliveryRoutes.deliveryDate));
    if (rows.length === 0) return [];

    // Las paradas sólo de esas hojas: antes se leían todas las de la base.
    const counts = await this.database
      .select({ count: deliveryStops.id, routeId: deliveryStops.routeId })
      .from(deliveryStops)
      .where(
        inArray(
          deliveryStops.routeId,
          rows.map((row) => row.id),
        ),
      );
    const countByRoute = new Map<string, number>();
    for (const row of counts)
      countByRoute.set(row.routeId, (countByRoute.get(row.routeId) ?? 0) + 1);

    return rows.map((row) => ({ ...row, stopCount: countByRoute.get(row.id) ?? 0 }));
  }

  /** La salida por defecto de la ciudad (Reparto), si se configuró: de ahí arranca el armado. */
  private async defaultStart(
    executor: Pick<Database, 'select'>,
    operatingSiteId: string,
  ): Promise<{ latitude: number; longitude: number } | null> {
    const [settings] = await executor
      .select({
        latitude: siteDeliverySettings.routeStartLatitude,
        longitude: siteDeliverySettings.routeStartLongitude,
      })
      .from(siteDeliverySettings)
      .where(eq(siteDeliverySettings.operatingSiteId, operatingSiteId))
      .limit(1);
    return settings?.latitude != null && settings.longitude != null
      ? { latitude: Number(settings.latitude), longitude: Number(settings.longitude) }
      : null;
  }

  /**
   * Cambiar la salida, la llegada o la hora de salida de una ruta (null vuelve a lo de la ciudad).
   * Sólo cambia los datos: no reordena las paradas, que pueden estar ordenadas a mano.
   */
  public async setRouteEndpoints(
    routeId: string,
    input: {
      departureTime?: string | null | undefined;
      end?: { address: string; latitude: number; longitude: number } | null | undefined;
      start?: { address: string; latitude: number; longitude: number } | null | undefined;
    },
  ) {
    const set: Partial<typeof deliveryRoutes.$inferInsert> = { updatedAt: new Date() };
    if (input.start !== undefined) {
      set.startAddress = input.start?.address ?? null;
      set.startLatitude = input.start ? input.start.latitude.toFixed(6) : null;
      set.startLongitude = input.start ? input.start.longitude.toFixed(6) : null;
    }
    if (input.end !== undefined) {
      set.endAddress = input.end?.address ?? null;
      set.endLatitude = input.end ? input.end.latitude.toFixed(6) : null;
      set.endLongitude = input.end ? input.end.longitude.toFixed(6) : null;
    }
    if (input.departureTime !== undefined) set.departureTime = input.departureTime || null;
    const [updated] = await this.database
      .update(deliveryRoutes)
      .set(set)
      .where(eq(deliveryRoutes.id, routeId))
      .returning({ id: deliveryRoutes.id });
    if (!updated) throw new DeliveryNotFoundError('No se encontró la ruta');
    return this.getRouteDetail(routeId);
  }

  /** De qué ciudad es una ruta (para ubicar sus direcciones cerca de ella). */
  public async routeSite(routeId: string): Promise<string> {
    const [route] = await this.database
      .select({ operatingSiteId: deliveryRoutes.operatingSiteId })
      .from(deliveryRoutes)
      .where(eq(deliveryRoutes.id, routeId))
      .limit(1);
    if (!route) throw new DeliveryNotFoundError('No se encontró la ruta');
    return route.operatingSiteId;
  }

  public async getRouteDetail(routeId: string) {
    const detail = await this.loadRouteDetail(this.database, routeId);
    if (!detail) throw new DeliveryNotFoundError('No se encontró la ruta');
    return detail;
  }

  private async loadRouteDetail(database: Database | DatabaseTransaction, routeId: string) {
    const [route] = await database
      .select()
      .from(deliveryRoutes)
      .where(eq(deliveryRoutes.id, routeId))
      .limit(1);
    if (!route) return null;

    const stops = await database
      .select({
        assignedUserDisplayName: users.displayName,
        assignedUserId: deliveryStops.assignedUserId,
        customerDisplayName: customers.displayName,
        deliveredAt: deliveryStops.deliveredAt,
        deliveryAddress: orders.deliveryAddressSnapshot,
        deliveryAddressLine2: orders.deliveryAddressLine2,
        // El enlace de ubicación es lo que el repartidor abre en el teléfono: sin esto, la lista que
        // se le pasa son direcciones escritas que hay que tipear en un mapa.
        deliveryLocationUrl: orders.deliveryLocationUrlSnapshot,
        /*
         * Las coordenadas del domicilio.
         *
         * El enlace compartido existe sólo si alguien lo mandó por chat, y en la mayoría de los
         * pedidos no está: la lista que se le pasaba al repartidor eran direcciones escritas para
         * tipear a mano en un mapa. Con esto se arma el enlace igual.
         */
        deliveryLatitude: customerAddresses.latitude,
        deliveryLongitude: customerAddresses.longitude,
        /*
         * La franja horaria: la que se cargó en el pedido y, si no tiene, la del domicilio. Es lo
         * que permite armar las franjas de la ruta (quién tiene que recibir antes o después de
         * cierta hora).
         */
        deliveryWindow: sql<
          string | null
        >`coalesce(nullif(trim(${orders.deliveryTimeSlot}), ''), ${customerAddresses.deliveryWindow})`,
        id: deliveryStops.id,
        // El barrio agrupa las paradas en la hoja: el repartidor ve dónde empieza cada tanda.
        neighborhood: neighborhoods.displayName,
        orderId: deliveryStops.orderId,
        paymentExpectation: orders.paymentExpectation,
        /*
         * Pago dividido (2026-11-17): lo que se cobra en efectivo, que es lo único que cobra quien
         * reparte. Null si el pedido se paga con un solo medio.
         */
        cashDueMinor: splitCashMinor,
        publicNumber: orders.publicNumber,
        sequence: deliveryStops.sequence,
        status: deliveryStops.status,
        totalMinor: orders.totalMinor,
      })
      .from(deliveryStops)
      .innerJoin(orders, eq(orders.id, deliveryStops.orderId))
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
      .leftJoin(neighborhoods, eq(neighborhoods.id, customerAddresses.neighborhoodId))
      .leftJoin(users, eq(users.id, deliveryStops.assignedUserId))
      .where(eq(deliveryStops.routeId, routeId))
      .orderBy(asc(deliveryStops.sequence));

    const detalles = await this.itemDetails(
      database,
      stops.map((stop) => ({
        customerDisplayName: stop.customerDisplayName,
        orderId: stop.orderId,
      })),
    );

    /*
     * La salida y la llegada: las de la ruta si se cambiaron; si no, las de la ciudad (Reparto) y,
     * para la salida, el origen de la ciudad.
     */
    const [defaults] = await database
      .select({
        endAddress: siteDeliverySettings.routeEndAddress,
        endLatitude: siteDeliverySettings.routeEndLatitude,
        endLongitude: siteDeliverySettings.routeEndLongitude,
        originLatitude: operatingSites.originLatitude,
        originLongitude: operatingSites.originLongitude,
        siteName: operatingSites.displayName,
        startAddress: siteDeliverySettings.routeStartAddress,
        startLatitude: siteDeliverySettings.routeStartLatitude,
        startLongitude: siteDeliverySettings.routeStartLongitude,
      })
      .from(operatingSites)
      .leftJoin(siteDeliverySettings, eq(siteDeliverySettings.operatingSiteId, operatingSites.id))
      .where(eq(operatingSites.id, route.operatingSiteId))
      .limit(1);
    const point = (
      address: string | null | undefined,
      latitude: string | null | undefined,
      longitude: string | null | undefined,
      own: boolean,
    ) =>
      address && latitude != null && longitude != null
        ? { address, latitude: Number(latitude), longitude: Number(longitude), own }
        : null;
    const start =
      point(route.startAddress, route.startLatitude, route.startLongitude, true) ??
      point(defaults?.startAddress, defaults?.startLatitude, defaults?.startLongitude, false) ??
      point(
        defaults ? `Origen de ${defaults.siteName}` : null,
        defaults?.originLatitude,
        defaults?.originLongitude,
        false,
      );
    const end =
      point(route.endAddress, route.endLatitude, route.endLongitude, true) ??
      point(defaults?.endAddress, defaults?.endLatitude, defaults?.endLongitude, false);

    return {
      ...route,
      departureTime: route.departureTime,
      end,
      start,
      stops: stops.map((stop) => ({
        ...stop,
        detail: detalles.get(stop.orderId) ?? '',
        // `numeric` llega como texto desde Postgres; el contrato pide números.
        deliveryLatitude: stop.deliveryLatitude === null ? null : Number(stop.deliveryLatitude),
        deliveryLongitude: stop.deliveryLongitude === null ? null : Number(stop.deliveryLongitude),
      })),
    };
  }

  /**
   * Borrar una propuesta.
   *
   * Sólo borradores: una ruta publicada ya está en el teléfono de alguien, y sus paradas entregadas
   * son parte de lo que pasó ese día. Una propuesta, en cambio, es un intento — y proponer es
   * barato, así que se acumulan. Sin poder borrarlas la lista se llena de "0 paradas · Borrador" y
   * deja de decir cuál es la ruta de mañana.
   *
   * Las paradas se van con la ruta por cascada, y los pedidos vuelven a estar disponibles para otra
   * ruta: `createRoute` excluye lo que está en una ruta activa, y ésta deja de existir.
   */
  public async deleteRoute(routeId: string, context: DeliveryContext) {
    return this.database.transaction(async (transaction) => {
      const [current] = await transaction
        .select({ status: deliveryRoutes.status })
        .from(deliveryRoutes)
        .where(eq(deliveryRoutes.id, routeId))
        .limit(1);
      if (!current) throw new DeliveryNotFoundError('No se encontró la ruta');
      // Se puede borrar siempre: una hoja es orden interno, no un documento (2026-11-09). Los
      // pedidos no se tocan: los entregados siguen entregados.
      const [stopCount] = await transaction
        .select({ total: sql<number>`count(*)` })
        .from(deliveryStops)
        .where(eq(deliveryStops.routeId, routeId));

      // La auditoría va antes del borrado: después la fila ya no está y no queda quién dice qué se
      // borró ni cuántas paradas tenía.
      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'delivery.route_deleted',
        actor: context.actorUserId
          ? { type: 'user', userId: context.actorUserId }
          : { type: 'system' },
        before: { status: current.status, stopCount: Number(stopCount?.total ?? 0) },
        correlationId: context.correlationId,
        entityId: routeId,
        entityType: 'delivery_route',
        requestId: context.requestId,
        source: context.source,
      });

      await transaction.delete(deliveryRoutes).where(eq(deliveryRoutes.id, routeId));
      return { deleted: true, stopCount: Number(stopCount?.total ?? 0) };
    });
  }

  public async publishRoute(routeId: string, context: DeliveryContext) {
    return this.database.transaction(async (transaction) => {
      const [current] = await transaction
        .select({ status: deliveryRoutes.status })
        .from(deliveryRoutes)
        .where(eq(deliveryRoutes.id, routeId))
        .limit(1);
      if (!current) throw new DeliveryNotFoundError('No se encontró la ruta');
      if (current.status !== 'draft')
        throw new DeliveryConflictError('Solo una ruta en borrador puede publicarse.');

      await transaction
        .update(deliveryRoutes)
        .set({ publishedAt: new Date(), status: 'published', updatedAt: new Date() })
        .where(eq(deliveryRoutes.id, routeId));
      // Con una hoja en la calle, su reparto también está en la calle.
      const [hoja] = await transaction
        .select({ deliveryRunId: deliveryRoutes.deliveryRunId })
        .from(deliveryRoutes)
        .where(eq(deliveryRoutes.id, routeId))
        .limit(1);
      if (hoja?.deliveryRunId) {
        await transaction
          .update(deliveryRuns)
          .set({ status: 'dispatched', updatedAt: new Date() })
          .where(
            and(
              eq(deliveryRuns.id, hoja.deliveryRunId),
              inArray(deliveryRuns.status, ['planned', 'consolidated']),
            ),
          );
      }

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'delivery.route_published',
        actor: context.actorUserId
          ? { type: 'user', userId: context.actorUserId }
          : { type: 'system' },
        correlationId: context.correlationId,
        entityId: routeId,
        entityType: 'delivery_route',
        requestId: context.requestId,
        source: context.source,
      });

      return this.loadRouteDetail(transaction, routeId);
    });
  }

  /** Two-pass sequence rewrite: every stop first moves to a value outside the real 1..n range, then
   * down to its final position, so the unique (routeId, sequence) index never sees a collision
   * mid-transaction. */
  public async reorderStops(routeId: string, orderedStopIds: readonly string[]) {
    return this.database.transaction(async (transaction) => {
      const stops = await transaction
        .select({ id: deliveryStops.id })
        .from(deliveryStops)
        .where(eq(deliveryStops.routeId, routeId));
      const knownIds = new Set(stops.map((stop) => stop.id));
      if (
        orderedStopIds.length !== stops.length ||
        !orderedStopIds.every((id) => knownIds.has(id))
      ) {
        throw new DeliveryConflictError('El nuevo orden no coincide con las paradas de la ruta.');
      }

      for (const [index, stopId] of orderedStopIds.entries()) {
        await transaction
          .update(deliveryStops)
          .set({ sequence: index + 1 + 100_000 })
          .where(eq(deliveryStops.id, stopId));
      }
      for (const [index, stopId] of orderedStopIds.entries()) {
        await transaction
          .update(deliveryStops)
          .set({ sequence: index + 1, updatedAt: new Date() })
          .where(eq(deliveryStops.id, stopId));
      }

      return this.loadRouteDetail(transaction, routeId);
    });
  }

  /**
   * Una hoja de ruta nunca es definitiva (2026-11-05): borrador o publicada, se le suman pedidos y
   * se le sacan paradas. Una ruta completada ya pasó y no se toca.
   */
  private async editableRoute(transaction: DatabaseTransaction, routeId: string) {
    const [route] = await transaction
      .select({
        deliveryDate: deliveryRoutes.deliveryDate,
        deliveryRunId: deliveryRoutes.deliveryRunId,
        operatingSiteId: deliveryRoutes.operatingSiteId,
        status: deliveryRoutes.status,
      })
      .from(deliveryRoutes)
      .where(eq(deliveryRoutes.id, routeId))
      .limit(1);
    if (!route) throw new DeliveryNotFoundError('No se encontró la ruta');
    if (route.status !== 'draft' && route.status !== 'published')
      throw new DeliveryConflictError('Esta ruta ya terminó: no se puede cambiar.');
    return route;
  }

  /**
   * Los pedidos de esa ciudad, ruteables y sin hoja, que son de ese día o del reparto de la hoja.
   *
   * Una hoja armada desde un reparto toma los pedidos del reparto sin mirar la fecha de cada uno.
   * Filtrando sólo por fecha, uno cuya fecha no coincidía entraba en la hoja pero, al sacarlo, no
   * volvía a ofrecerse en ninguna (2026-11-09).
   */
  private async freeOrders(
    database: Database | DatabaseTransaction,
    route: { deliveryDate: string; deliveryRunId: string | null; operatingSiteId: string },
  ) {
    const routed = database
      .select({ orderId: deliveryStops.orderId })
      .from(deliveryStops)
      .innerJoin(deliveryRoutes, eq(deliveryRoutes.id, deliveryStops.routeId))
      .where(inArray(deliveryRoutes.status, ['draft', 'published']));
    return database
      .select({
        customerDisplayName: customers.displayName,
        deliveryAddress: orders.deliveryAddressSnapshot,
        id: orders.id,
        latitude: customerAddresses.latitude,
        longitude: customerAddresses.longitude,
        neighborhood: neighborhoods.displayName,
        publicNumber: orders.publicNumber,
        zone: zoneLabelSql(),
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .innerJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
      .leftJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
      .leftJoin(neighborhoods, eq(neighborhoods.id, customerAddresses.neighborhoodId))
      .where(
        and(
          eq(orders.operatingSiteId, route.operatingSiteId),
          route.deliveryRunId
            ? or(
                eq(orders.deliveryDate, route.deliveryDate),
                eq(orders.deliveryRunId, route.deliveryRunId),
              )
            : eq(orders.deliveryDate, route.deliveryDate),
          inArray(orders.status, ROUTABLE_STATUSES),
          notInArray(orders.id, routed),
        ),
      )
      .orderBy(asc(customers.displayName));
  }

  /** Lo que se le puede sumar a una hoja. Los que no tienen ubicación se dicen, pero no entran. */
  public async availableOrders(routeId: string) {
    return this.database.transaction(async (transaction) => {
      const route = await this.editableRoute(transaction, routeId);
      const free = await this.freeOrders(transaction, route);
      return free.map(({ latitude, longitude, ...order }) => ({
        ...order,
        located: latitude !== null && longitude !== null,
      }));
    });
  }

  /**
   * Sumar pedidos a una hoja, también publicada. Van al final: quien arma la ruta los acomoda
   * arrastrando o con el orden manual. El enlace del repartidor lee la hoja en vivo, así que los ve
   * al recargar.
   */
  public async addStops(routeId: string, orderIds: readonly string[], context: DeliveryContext) {
    return this.database.transaction(async (transaction) => {
      const route = await this.editableRoute(transaction, routeId);
      const free = await this.freeOrders(transaction, route);
      const byId = new Map(free.map((order) => [order.id, order]));
      const wanted = [...new Set(orderIds)];
      const missing = wanted.filter((id) => !byId.has(id));
      if (missing.length > 0)
        throw new DeliveryConflictError(
          'Algún pedido ya no se puede sumar: cambió de día, de estado o ya está en otra hoja.',
        );
      if (wanted.some((id) => byId.get(id)?.latitude === null))
        throw new DeliveryConflictError(
          'Algún pedido no tiene la ubicación confirmada. Confirmala en la ficha del cliente.',
        );

      const [last] = await transaction
        .select({ sequence: sql<number>`coalesce(max(${deliveryStops.sequence}), 0)` })
        .from(deliveryStops)
        .where(eq(deliveryStops.routeId, routeId));
      const start = Number(last?.sequence ?? 0);
      await transaction
        .insert(deliveryStops)
        .values(
          wanted.map((orderId, index) => ({ orderId, routeId, sequence: start + index + 1 })),
        );
      await transaction
        .update(deliveryRoutes)
        .set({ updatedAt: new Date() })
        .where(eq(deliveryRoutes.id, routeId));

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'delivery.route_stops_added',
        actor: context.actorUserId
          ? { type: 'user', userId: context.actorUserId }
          : { type: 'system' },
        after: { orderIds: wanted, status: route.status },
        correlationId: context.correlationId,
        entityId: routeId,
        entityType: 'delivery_route',
        requestId: context.requestId,
        source: context.source,
      });
      return this.loadRouteDetail(transaction, routeId);
    });
  }

  /**
   * Sacar una parada de la hoja. El pedido no se toca: queda libre para otra hoja. Una parada
   * entregada es parte de lo que pasó ese día y no se saca.
   */
  public async removeStop(routeId: string, stopId: string, context: DeliveryContext) {
    return this.database.transaction(async (transaction) => {
      const route = await this.editableRoute(transaction, routeId);
      const [stop] = await transaction
        .select({ orderId: deliveryStops.orderId, status: deliveryStops.status })
        .from(deliveryStops)
        .where(and(eq(deliveryStops.id, stopId), eq(deliveryStops.routeId, routeId)))
        .limit(1);
      if (!stop) throw new DeliveryNotFoundError('No se encontró la parada');
      if (stop.status === 'delivered')
        throw new DeliveryConflictError('Esa parada ya se entregó: no se puede sacar de la hoja.');

      await transaction.delete(deliveryStops).where(eq(deliveryStops.id, stopId));
      // Los números de parada quedan seguidos (1, 2, 3…), en dos pasos por el índice único.
      const rest = await transaction
        .select({ id: deliveryStops.id })
        .from(deliveryStops)
        .where(eq(deliveryStops.routeId, routeId))
        .orderBy(asc(deliveryStops.sequence));
      for (const [index, row] of rest.entries()) {
        await transaction
          .update(deliveryStops)
          .set({ sequence: index + 1 + 100_000 })
          .where(eq(deliveryStops.id, row.id));
      }
      for (const [index, row] of rest.entries()) {
        await transaction
          .update(deliveryStops)
          .set({ sequence: index + 1, updatedAt: new Date() })
          .where(eq(deliveryStops.id, row.id));
      }
      await transaction
        .update(deliveryRoutes)
        .set({ updatedAt: new Date() })
        .where(eq(deliveryRoutes.id, routeId));

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'delivery.route_stop_removed',
        actor: context.actorUserId
          ? { type: 'user', userId: context.actorUserId }
          : { type: 'system' },
        before: { orderId: stop.orderId, status: route.status, stopStatus: stop.status },
        correlationId: context.correlationId,
        entityId: routeId,
        entityType: 'delivery_route',
        requestId: context.requestId,
        source: context.source,
      });
      return this.loadRouteDetail(transaction, routeId);
    });
  }

  /**
   * Qué lleva cada pedido, ya escrito y listo para mostrar.
   *
   * Una consulta para todas las paradas y no una por parada: una hoja de ruta de veinte paradas
   * son veinte viajes a la base que se resuelven con uno.
   */
  private async itemDetails(
    database: Database | DatabaseTransaction,
    paradas: readonly { customerDisplayName: string; orderId: string }[],
  ): Promise<Map<string, string>> {
    const detalles = new Map<string, string>();
    if (paradas.length === 0) return detalles;

    const lineas = await database
      .select({
        // Sale del catálogo y no de comparar el nombre: una variedad que después se renombró sigue
        // reconociéndose como Intuitivo.
        composable: sql<boolean>`coalesce(${productFamilies.kind} = 'COMPOSABLE', false)`,
        familyName: orderItems.productNameSnapshot,
        id: orderItems.id,
        orderId: orderItems.orderId,
        quantityUnits: orderItems.quantityUnits,
        variantName: orderItems.variantSnapshot,
      })
      .from(orderItems)
      .leftJoin(productVariants, eq(productVariants.id, orderItems.productVariantId))
      .leftJoin(productFamilies, eq(productFamilies.id, productVariants.productFamilyId))
      .where(
        inArray(
          orderItems.orderId,
          paradas.map((parada) => parada.orderId),
        ),
      )
      // Sin orden explícito la línea de un pedido de dos viandas puede cambiar entre lecturas, y
      // el operador que compara la hoja de ruta con el mensaje de WhatsApp ve dos textos distintos.
      .orderBy(orderItems.createdAt, orderItems.productNameSnapshot);

    for (const parada of paradas) {
      detalles.set(
        parada.orderId,
        deliveryDetail(lineas.filter((linea) => linea.orderId === parada.orderId)),
      );
    }
    return detalles;
  }

  /**
   * El enlace del repartidor.
   *
   * No hay cuenta que crear: quien reparte hoy puede no ser quien reparte mañana, y pedirle al
   * equipo que dé de alta y de baja usuarios para eso era una gestión que nadie iba a hacer. Lo que
   * existe de verdad es una ruta de un día, así que el acceso es a esa ruta: se genera, se manda
   * por WhatsApp y vence. Si se filtra, lo que expone es la hoja de un día —nombres de pila,
   * direcciones y qué cobrar— y no una cuenta del sistema.
   *
   * El token se guarda hasheado, como todos: si la base se filtra, los enlaces vivos no viajan con
   * ella. Generar uno nuevo revoca el anterior — dos enlaces vivos de la misma ruta es alguien
   * repartiendo con una hoja que ya no vale.
   */
  public async issueRouteLink(
    routeId: string,
    ttlHours: number,
    context: DeliveryContext,
  ): Promise<{ expiresAt: Date; token: string }> {
    return this.database.transaction(async (transaction) => {
      const [route] = await transaction
        .select({
          deliveryDate: deliveryRoutes.deliveryDate,
          deliveryRunId: deliveryRoutes.deliveryRunId,
          status: deliveryRoutes.status,
        })
        .from(deliveryRoutes)
        .where(eq(deliveryRoutes.id, routeId))
        .limit(1);
      if (!route) throw new DeliveryNotFoundError('No se encontró la ruta');
      if (route.status === 'completed') {
        throw new DeliveryConflictError('Esta ruta ya terminó.');
      }
      // Ya no hay "publicar": pasarle el enlace a alguien es lo que la pone en la calle.
      if (route.deliveryRunId) {
        await transaction
          .update(deliveryRuns)
          .set({ status: 'dispatched', updatedAt: new Date() })
          .where(
            and(
              eq(deliveryRuns.id, route.deliveryRunId),
              inArray(deliveryRuns.status, ['planned', 'consolidated']),
            ),
          );
      }

      await transaction
        .update(accessTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(accessTokens.deliveryRouteId, routeId), isNull(accessTokens.revokedAt)));

      const token = createAccessToken();
      const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
      await transaction.insert(accessTokens).values({
        createdByUserId: context.actorUserId ?? null,
        deliveryRouteId: routeId,
        expiresAt,
        kind: 'route_access',
        label: `Reparto ${route.deliveryDate}`,
        tokenHash: hashAccessToken(token),
      });

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'delivery.route_link_issued',
        actor: context.actorUserId
          ? { type: 'user', userId: context.actorUserId }
          : { type: 'system' },
        after: { expiresAt: expiresAt.toISOString() },
        correlationId: context.correlationId,
        entityId: routeId,
        entityType: 'delivery_route',
        requestId: context.requestId,
        source: context.source,
      });

      return { expiresAt, token };
    });
  }

  /** Cortar el acceso de un enlace ya entregado, sin tocar la ruta. */
  public async revokeRouteLink(routeId: string, context: DeliveryContext) {
    await this.database
      .update(accessTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(accessTokens.deliveryRouteId, routeId), isNull(accessTokens.revokedAt)));
    await new AuditService(new PostgresAuditSink(this.database)).record({
      action: 'delivery.route_link_revoked',
      actor: context.actorUserId
        ? { type: 'user', userId: context.actorUserId }
        : { type: 'system' },
      correlationId: context.correlationId,
      entityId: routeId,
      entityType: 'delivery_route',
      requestId: context.requestId,
      source: context.source,
    });
  }

  /**
   * La ruta que abre un enlace, o nada si el enlace no sirve.
   *
   * Nunca dice por qué: a quien tiene un enlace vencido le sirve lo mismo "pedí uno nuevo", y un
   * mensaje distinto por cada causa le contaría a quien lo encontró de casualidad qué tan cerca
   * estuvo.
   */
  private async routeIdForToken(rawToken: string): Promise<string | null> {
    const [record] = await this.database
      .select({
        deliveryRouteId: accessTokens.deliveryRouteId,
        expiresAt: accessTokens.expiresAt,
        id: accessTokens.id,
        revokedAt: accessTokens.revokedAt,
      })
      .from(accessTokens)
      .where(
        and(
          eq(accessTokens.tokenHash, hashAccessToken(rawToken)),
          eq(accessTokens.kind, 'route_access'),
        ),
      )
      .limit(1);
    if (!record?.deliveryRouteId) return null;
    if (record.revokedAt || record.expiresAt <= new Date()) return null;
    await this.database
      .update(accessTokens)
      .set({ lastUsedAt: new Date(), useCount: sql`${accessTokens.useCount} + 1` })
      .where(eq(accessTokens.id, record.id));
    return record.deliveryRouteId;
  }

  /**
   * La hoja de reparto que ve quien tiene el enlace.
   *
   * Lleva lo que hace falta para entregar y nada más: nombre de pila, dirección, cómo entrar, en
   * qué horario recibe, qué entregar, cuánto cobrar y con qué medio. Sin teléfono, sin apellido,
   * sin historial — la consulta directamente no los selecciona, así que no hay nada acá que se
   * pueda filtrar por error.
   */
  public async routeSheetByToken(rawToken: string) {
    const routeId = await this.routeIdForToken(rawToken);
    if (!routeId) return null;

    const [route] = await this.database
      .select({
        deliveryDate: deliveryRoutes.deliveryDate,
        id: deliveryRoutes.id,
        label: deliveryRoutes.label,
        originLatitude: operatingSites.originLatitude,
        originLongitude: operatingSites.originLongitude,
        siteName: operatingSites.displayName,
        status: deliveryRoutes.status,
      })
      .from(deliveryRoutes)
      .innerJoin(operatingSites, eq(operatingSites.id, deliveryRoutes.operatingSiteId))
      .where(eq(deliveryRoutes.id, routeId))
      .limit(1);
    if (!route) return null;

    /*
     * Quien reparte sólo cobra el efectivo (2026-10-25): de una transferencia no le llega ni el
     * monto ni el medio, y la parada cuenta como pagada (se entrega, no se cobra). Los totales de la
     * hoja quedan en el efectivo.
     */
    const stops = (await this.sheetStops(routeId)).map((stop) =>
      stop.cashMinor === 0
        ? {
            ...stop,
            collectedMinor: 0,
            paymentExpectation: '',
            prepaid: true,
            totalMinor: 0,
            transferMinor: 0,
          }
        : stop.splitCashMethods === null
          ? stop
          : // Pago dividido (2026-11-17): cobra sólo la parte en efectivo.
            {
              ...stop,
              paymentExpectation: `${stop.splitCashMethods} (el resto es transferencia)`,
              totalMinor: stop.cashMinor,
              transferMinor: 0,
            },
    );
    return {
      deliveryDate: route.deliveryDate,
      label: route.label,
      originLatitude: route.originLatitude === null ? null : Number(route.originLatitude),
      originLongitude: route.originLongitude === null ? null : Number(route.originLongitude),
      failureReasons: await this.database
        .select({ displayName: cancellationReasons.displayName, id: cancellationReasons.id })
        .from(cancellationReasons)
        .where(eq(cancellationReasons.active, true))
        .orderBy(asc(cancellationReasons.sortOrder)),
      siteName: route.siteName,
      stops,
      ...this.sheetTotals(stops),
    };
  }

  /** Que la parada sea de la ruta de ese enlace. Sin esto, con un enlace válido se podría tocar
   * cualquier parada del sistema pasando otro id. */
  private async stopInTokenRoute(rawToken: string, stopId: string): Promise<string> {
    const routeId = await this.routeIdForToken(rawToken);
    if (!routeId) throw new DeliveryNotFoundError('El enlace de la ruta no es válido');
    const [stop] = await this.database
      .select({ routeId: deliveryStops.routeId })
      .from(deliveryStops)
      .where(eq(deliveryStops.id, stopId))
      .limit(1);
    if (!stop || stop.routeId !== routeId)
      throw new DeliveryNotFoundError('No se encontró la parada');
    return routeId;
  }

  /**
   * "No se pudo entregar", desde el enlace.
   *
   * Quien está en la puerta es quien sabe que la entrega falló, y era lo único que la app de
   * reparto hacía y el sitio no: sin esto, una parada que no se pudo entregar quedaba pendiente
   * para siempre o se marcaba entregada, que es peor. El motivo sale de la misma lista cerrada que
   * usa el panel, porque después se cuenta cuántas entregas fallaron y por qué.
   */
  public async reportFailedByToken(
    rawToken: string,
    stopId: string,
    cancellationReasonId: string,
    context: DeliveryContext,
  ) {
    await this.stopInTokenRoute(rawToken, stopId);
    return this.reportFailedDelivery(stopId, cancellationReasonId, undefined, context);
  }

  /** Los tres avisos al cliente, desde el enlace: voy en camino, llegué, entregado. */
  public async triggerMessageByToken(
    rawToken: string,
    stopId: string,
    action: TriggerAction,
    context: DeliveryContext,
  ) {
    await this.stopInTokenRoute(rawToken, stopId);
    return this.triggerMessage(stopId, action, context);
  }

  /** Las paradas de una ruta con todo lo que hace falta para entregarlas. */
  private async sheetStops(routeId: string) {
    const rows = await this.database
      .select({
        accessNotes: customerAddresses.accessNotes,
        collectedMinor: sql<number>`coalesce((
          select sum(c.amount_minor) from cash_collections c where c.order_id = ${orders.id}
        ), 0)`,
        customerDisplayName: customers.displayName,
        deliveryAddress: orders.deliveryAddressSnapshot,
        deliveryAddressLine2: orders.deliveryAddressLine2,
        deliveryLatitude: customerAddresses.latitude,
        deliveryLocationUrl: orders.deliveryLocationUrlSnapshot,
        deliveryLongitude: customerAddresses.longitude,
        deliveryNote: deliveryStops.deliveryNote,
        /*
         * La franja horaria: la que se cargó en el pedido y, si no tiene, la del domicilio. Es lo
         * que permite armar las franjas de la ruta (quién tiene que recibir antes o después de
         * cierta hora).
         */
        deliveryWindow: sql<
          string | null
        >`coalesce(nullif(trim(${orders.deliveryTimeSlot}), ''), ${customerAddresses.deliveryWindow})`,
        id: deliveryStops.id,
        // El barrio agrupa las paradas en la hoja: el repartidor ve dónde empieza cada tanda.
        neighborhood: neighborhoods.displayName,
        orderId: deliveryStops.orderId,
        paymentExpectation: orders.paymentExpectation,
        prepaid: sql<boolean>`coalesce(${payments.status} = 'PAID', false)`,
        /*
         * Si el medio de pago del pedido es efectivo, según el catálogo de medios (por nombre o
         * código); un medio que no está en el catálogo se reconoce por la palabra "efectivo".
         */
        isCash: sql<boolean>`coalesce((select pm.is_cash from payment_methods pm where lower(pm.display_name) = lower(${orders.paymentExpectation}) or lower(pm.code) = lower(${orders.paymentExpectation}) limit 1), lower(${orders.paymentExpectation}) like '%efectivo%')`,
        // Cobrado: el tilde de Pedidos o el pago registrado.
        paid: sql<boolean>`(${orders.paidAt} is not null or coalesce(${payments.status} = 'PAID', false))`,
        // Pago dividido (2026-11-17): la parte en efectivo, sus medios, y si la otra ya entró.
        splitCashMethods,
        splitCashMinor,
        splitTransferPaid,
        publicNumber: orders.publicNumber,
        sequence: deliveryStops.sequence,
        status: deliveryStops.status,
        totalMinor: orders.totalMinor,
      })
      .from(deliveryStops)
      .innerJoin(orders, eq(orders.id, deliveryStops.orderId))
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
      .leftJoin(neighborhoods, eq(neighborhoods.id, customerAddresses.neighborhoodId))
      .leftJoin(payments, eq(payments.orderId, orders.id))
      .where(eq(deliveryStops.routeId, routeId))
      .orderBy(asc(deliveryStops.sequence));

    const detalles = await this.itemDetails(
      this.database,
      rows.map((row) => ({ customerDisplayName: row.customerDisplayName, orderId: row.orderId })),
    );

    return rows
      .map(
        ({ customerDisplayName, splitCashMethods, splitCashMinor, splitTransferPaid, ...row }) => {
          /*
           * Cuánto de la parada es efectivo y cuánto transferencia. Un pedido con un solo medio es
           * todo una cosa o la otra; uno dividido (2026-11-17), lo que dicen sus partes.
           */
          const split = splitCashMinor !== null;
          const cashMinor = split ? Number(splitCashMinor) : row.isCash ? row.totalMinor : 0;
          return {
            ...row,
            cashMinor,
            customerDisplayName,
            splitCashMethods: split ? (splitCashMethods ?? '') : null,
            transferMinor: row.totalMinor - cashMinor,
            transferPaid: split ? Boolean(splitTransferPaid) : row.paid,
          };
        },
      )
      .map(({ customerDisplayName, orderId, ...row }) => ({
        ...row,
        collectedMinor: Number(row.collectedMinor),
        customerFirstName: customerDisplayName.split(' ')[0] ?? customerDisplayName,
        deliveryLatitude: row.deliveryLatitude === null ? null : Number(row.deliveryLatitude),
        deliveryLongitude: row.deliveryLongitude === null ? null : Number(row.deliveryLongitude),
        detail: detalles.get(orderId) ?? '',
      }));
  }

  /**
   * Cómo va la ruta, para quien la mira desde el panel.
   *
   * Es la misma cuenta que ve quien reparte, no una segunda: cuántas entregó, cuánta plata levantó
   * y cuánta falta. Que las dos pantallas discrepen sobre cuánto hay en la calle sería peor que no
   * mostrarlo.
   */
  public async routeProgress(routeId: string) {
    const stops = await this.sheetStops(routeId);
    return this.sheetTotals(stops);
  }

  /** Lo que hay que rendir y lo que falta entregar, calculado una vez para toda la hoja. */
  private sheetTotals(
    stops: readonly {
      cashMinor: number;
      collectedMinor: number;
      prepaid: boolean;
      status: string;
      totalMinor: number;
      transferMinor: number;
      transferPaid: boolean;
    }[],
  ) {
    /*
     * El total de la ruta, partido en efectivo y transferencia, y las transferencias en cobradas y
     * no cobradas (2026-10-22): es lo que se mira para saber qué plata vuelve en mano y qué hay que
     * ir a buscar al banco.
     */
    // Un pedido dividido (2026-11-17) suma su efectivo a un lado y su transferencia al otro.
    const sum = (
      list: readonly (typeof stops)[number][],
      amount: 'cashMinor' | 'totalMinor' | 'transferMinor',
    ) => list.reduce((total, stop) => total + stop[amount], 0);
    const breakdown = {
      cashMinor: sum(stops, 'cashMinor'),
      totalMinor: sum(stops, 'totalMinor'),
      transferMinor: sum(stops, 'transferMinor'),
      transferPaidMinor: sum(
        stops.filter((stop) => stop.transferPaid),
        'transferMinor',
      ),
      transferUnpaidMinor: sum(
        stops.filter((stop) => !stop.transferPaid),
        'transferMinor',
      ),
    };
    return {
      ...breakdown,
      collectedMinor: stops.reduce((total, stop) => total + stop.collectedMinor, 0),
      deliveredCount: stops.filter((stop) => stop.status === 'delivered').length,
      pendingCollectionMinor: stops
        .filter((stop) => stop.status !== 'delivered' && !stop.prepaid)
        .reduce((total, stop) => total + stop.totalMinor, 0),
      stopCount: stops.length,
    };
  }

  /**
   * Confirmar una entrega desde el enlace.
   *
   * Cobrar es parte de entregar, así que va en el mismo movimiento y en la misma transacción: una
   * entrega marcada sin su cobro es plata que nadie sabe que está en la calle. Lo cobrado se
   * registra como una cobranza de la ruta —no de un usuario, porque no hay usuario— y el pedido
   * queda `TO_SETTLE` si el medio es efectivo, que es lo que después se rinde.
   */
  public async confirmStopByToken(
    rawToken: string,
    stopId: string,
    input: { collected: boolean; note?: string | undefined },
    context: DeliveryContext,
  ) {
    const routeId = await this.routeIdForToken(rawToken);
    if (!routeId) throw new DeliveryNotFoundError('El enlace de la ruta no es válido');

    return this.database.transaction(async (transaction) => {
      const [stop] = await transaction
        .select({
          orderId: deliveryStops.orderId,
          paymentExpectation: orders.paymentExpectation,
          prepaid: sql<boolean>`coalesce(${payments.status} = 'PAID', false)`,
          routeId: deliveryStops.routeId,
          splitCashMethods,
          splitCashMinor,
          status: deliveryStops.status,
          totalMinor: orders.totalMinor,
        })
        .from(deliveryStops)
        .innerJoin(orders, eq(orders.id, deliveryStops.orderId))
        .leftJoin(payments, eq(payments.orderId, orders.id))
        .where(eq(deliveryStops.id, stopId))
        .limit(1);
      if (!stop || stop.routeId !== routeId)
        throw new DeliveryNotFoundError('No se encontró la parada');
      if (stop.status === 'delivered') {
        throw new DeliveryConflictError('Esa parada ya está confirmada.');
      }

      await transaction
        .update(deliveryStops)
        .set({
          deliveredAt: new Date(),
          deliveryNote: input.note?.trim() ? input.note.trim() : null,
          status: 'delivered',
          updatedAt: new Date(),
        })
        .where(eq(deliveryStops.id, stopId));

      const [order] = await transaction
        .select({ status: orders.status })
        .from(orders)
        .where(eq(orders.id, stop.orderId))
        .limit(1);
      if (order && order.status !== 'DELIVERED') {
        await transaction
          .update(orders)
          .set({ status: 'DELIVERED', updatedAt: new Date() })
          .where(eq(orders.id, stop.orderId));
        await transaction.insert(orderStatusHistory).values({
          actorUserId: null,
          fromStatus: order.status,
          orderId: stop.orderId,
          reason: 'Entrega confirmada desde el enlace de la ruta',
          toStatus: 'DELIVERED',
        });
      }

      /*
       * Pago dividido (2026-11-17): quien reparte cobra sólo el efectivo, y eso tilda la parte en
       * efectivo del pedido. La transferencia se tilda aparte, desde Pedidos.
       */
      const split = stop.splitCashMinor !== null;
      if (split && input.collected && Number(stop.splitCashMinor) > 0) {
        await transaction
          .update(orderPaymentParts)
          .set({ paidAt: new Date(), paidByUserId: null, updatedAt: new Date() })
          .where(
            and(
              eq(orderPaymentParts.orderId, stop.orderId),
              isNull(orderPaymentParts.paidAt),
              sql`coalesce((select pm.is_cash from payment_methods pm where lower(pm.display_name) = lower(${orderPaymentParts.method}) or lower(pm.code) = lower(${orderPaymentParts.method}) limit 1), lower(${orderPaymentParts.method}) like '%efectivo%')`,
            ),
          );
        await syncPaidFromParts(transaction, stop.orderId);
      }
      const due = split
        ? {
            amountMinor: Number(stop.splitCashMinor),
            method: stop.splitCashMethods ?? stop.paymentExpectation,
          }
        : { amountMinor: stop.totalMinor, method: stop.paymentExpectation };
      if (input.collected && !stop.prepaid && due.amountMinor > 0) {
        await transaction
          .insert(payments)
          .values({
            amountMinor: stop.totalMinor,
            expectedMethod: stop.paymentExpectation,
            orderId: stop.orderId,
            status: 'PENDING',
          })
          .onConflictDoNothing();
        await transaction.insert(cashCollections).values({
          amountMinor: due.amountMinor,
          deliveryRouteId: routeId,
          method: due.method,
          orderId: stop.orderId,
        });
        const [method] = await transaction
          .select({ isCash: paymentMethods.isCash })
          .from(paymentMethods)
          .where(eq(paymentMethods.code, due.method))
          .limit(1);
        // Lo que se cobró en mano queda para rendir; lo demás ya está en la cuenta.
        const enMano = split || (method?.isCash ?? /efectivo/i.test(due.method));
        await transaction
          .update(payments)
          .set({ status: enMano ? 'TO_SETTLE' : 'PAID', updatedAt: new Date() })
          .where(eq(payments.orderId, stop.orderId));
      }

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'delivery.stop_confirmed_by_link',
        actor: { type: 'system' },
        after: { collected: input.collected, status: 'delivered' },
        before: { status: stop.status },
        correlationId: context.correlationId,
        entityId: stopId,
        entityType: 'delivery_stop',
        metadata: { routeId },
        requestId: context.requestId,
        source: context.source,
      });

      return { id: stopId, status: 'delivered' as const };
    });
  }

  public async updateStopStatus(
    stopId: string,
    status: StopStatus,
    actorUserId: string | undefined,
    context: DeliveryContext,
  ) {
    return this.database.transaction(async (transaction) => {
      const [stop] = await transaction
        .select({ orderId: deliveryStops.orderId, status: deliveryStops.status })
        .from(deliveryStops)
        .where(eq(deliveryStops.id, stopId))
        .limit(1);
      if (!stop) throw new DeliveryNotFoundError('No se encontró la parada');

      await transaction
        .update(deliveryStops)
        .set({
          deliveredAt: status === 'delivered' ? new Date() : null,
          status,
          updatedAt: new Date(),
        })
        .where(eq(deliveryStops.id, stopId));

      if (status === 'delivered') {
        const [order] = await transaction
          .select({ status: orders.status })
          .from(orders)
          .where(eq(orders.id, stop.orderId))
          .limit(1);
        if (order && order.status !== 'DELIVERED') {
          await transaction
            .update(orders)
            .set({ status: 'DELIVERED', updatedAt: new Date() })
            .where(eq(orders.id, stop.orderId));
          await transaction.insert(orderStatusHistory).values({
            actorUserId: actorUserId ?? null,
            fromStatus: order.status,
            orderId: stop.orderId,
            reason: 'Entrega confirmada por el repartidor',
            toStatus: 'DELIVERED',
          });
        }
      }

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'delivery.stop_status_changed',
        actor: actorUserId ? { type: 'user', userId: actorUserId } : { type: 'system' },
        after: { status },
        before: { status: stop.status },
        correlationId: context.correlationId,
        entityId: stopId,
        entityType: 'delivery_stop',
        requestId: context.requestId,
        source: context.source,
      });

      return { id: stopId, status };
    });
  }

  /**
   * The delivery that could not be handed over.
   *
   * Until now "delivered" was the only ending a repartidor could record, so a failed drop either
   * got marked delivered or was left hanging on the route forever. This cancels the order with a
   * category and closes the stop in one transaction.
   *
   * Deliberately its own method rather than letting the delivery app call the order-cancel
   * endpoint: that one requires `orders.cancel`, which a repartidor has no business holding, and
   * it would mean shipping order ids to a client that is otherwise kept PII-thin.
   */
  public async reportFailedDelivery(
    stopId: string,
    cancellationReasonId: string,
    actorUserId: string | undefined,
    context: DeliveryContext,
  ) {
    return this.database.transaction(async (transaction) => {
      const [stop] = await transaction
        .select({ orderId: deliveryStops.orderId, status: deliveryStops.status })
        .from(deliveryStops)
        .where(eq(deliveryStops.id, stopId))
        .limit(1);
      if (!stop) throw new DeliveryNotFoundError('No se encontró la parada');

      const [reason] = await transaction
        .select({ displayName: cancellationReasons.displayName, id: cancellationReasons.id })
        .from(cancellationReasons)
        .where(eq(cancellationReasons.id, cancellationReasonId))
        .limit(1);
      if (!reason) throw new DeliveryNotFoundError('No se encontró el motivo de cancelación');

      await transaction
        .update(deliveryStops)
        .set({ deliveredAt: null, status: 'skipped', updatedAt: new Date() })
        .where(eq(deliveryStops.id, stopId));

      const [order] = await transaction
        .select({ status: orders.status })
        .from(orders)
        .where(eq(orders.id, stop.orderId))
        .limit(1);
      if (order && order.status !== 'CANCELLED') {
        await transaction
          .update(orders)
          .set({
            cancellationNotes: 'Reportado desde la app de reparto',
            cancellationReasonId: reason.id,
            status: 'CANCELLED',
            updatedAt: new Date(),
          })
          .where(eq(orders.id, stop.orderId));
        await transaction.insert(orderStatusHistory).values({
          actorUserId: actorUserId ?? null,
          fromStatus: order.status,
          orderId: stop.orderId,
          reason: `Entrega fallida: ${reason.displayName}`,
          toStatus: 'CANCELLED',
        });
      }

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'delivery.stop_failed',
        actor: actorUserId ? { type: 'user', userId: actorUserId } : { type: 'system' },
        after: { cancellationReason: reason.displayName, status: 'skipped' },
        before: { status: stop.status },
        correlationId: context.correlationId,
        entityId: stopId,
        entityType: 'delivery_stop',
        requestId: context.requestId,
        source: context.source,
      });

      return { id: stopId, status: 'skipped' as const };
    });
  }

  /**
   * "Estoy en camino / en el domicilio / gracias por su compra" — semantic actions only; the
   * repartidor never sees or handles the customer's number (DELIVERY_AND_ROUTES.md "Mensajes"). No
   * matching active template (an operator hasn't configured one for that actionKey yet) or no
   * WhatsApp identity on file both come back as a clean `sent:false`, not an error — a trigger with
   * nothing configured to send is an expected, recoverable state, not a bug.
   */
  public async triggerMessage(
    stopId: string,
    action: TriggerAction,
    context: DeliveryContext,
  ): Promise<{ reason?: string; sent: boolean }> {
    const [stop] = await this.database
      .select({
        customerId: orders.customerId,
        operatingSiteId: orders.operatingSiteId,
      })
      .from(deliveryStops)
      .innerJoin(orders, eq(orders.id, deliveryStops.orderId))
      .where(eq(deliveryStops.id, stopId))
      .limit(1);
    if (!stop) throw new DeliveryNotFoundError('No se encontró la parada');

    const [template] = await this.database
      .select({ body: messageTemplates.body })
      .from(messageTemplates)
      .where(and(eq(messageTemplates.actionKey, action), eq(messageTemplates.active, true)))
      .limit(1);
    if (!template) return { reason: 'no_template', sent: false };

    return this.messaging.sendToCustomer(stop.customerId, stop.operatingSiteId, template.body, {
      actorUserId: context.actorUserId,
      correlationId: context.correlationId,
      requestId: context.requestId,
      source: context.source,
    });
  }
}
