import { randomUUID } from 'node:crypto';

import {
  isNotNull,
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  lte,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';

import { AuditService, type JsonValue } from '@verdeo/audit';
import {
  assertCoordinatePair,
  argentinePhoneKey,
  assertTemplateVariables,
  neighborhoodKey,
  normalizeCustomerIdentity,
  normalizeCustomerText,
  renderTemplate,
  splitAddressDetail,
} from '@verdeo/customers';
import {
  decideAutoAccept,
  distanceKm,
  GeocodingProviderError,
  LOCALITY_RADIUS_KM,
  parseCoordinatesFromLocationUrl,
  parsePastedCoordinates,
  validateGeocodingCandidates,
  zoneNamedInAddress,
  type AutoAcceptRules,
  type GeocodingProvider,
  type PlaceFinder,
} from '@verdeo/geocoding';
import { LABEL_FIELDS, LABEL_LAYOUTS, NAME_POSITIONS } from '@verdeo/labels';
import {
  assertOrderTransitionPolicy,
  buildKitchenSummary,
  buildKitchenLabels,
  buildLabels,
  calculateLineTotal,
  compareProducts,
  intuitivoUnitPriceMinor,
  calculateOrderTotal,
  isNoCharge,
  NO_CHARGE_PAYMENT_CODE,
  deliveryOptions,
  resolveDeliveryDate,
  weekdayOf,
  emailMenuFamily,
  matchEmailOffering,
  matchOffering,
  mergeByLooseName,
  normalizeMenuName,
  resolveOrderComposition,
  type IntuitivoPricingMode,
  type IntuitivoPricingRule,
  type KitchenSourceLine,
  type OrderExportRow,
  type PeriodReportOrder,
  type OrderStatus,
} from '@verdeo/orders';

import { estimateRouteMinutes } from '@verdeo/routing';

import type { Database } from '../index.js';
import { auditEvents } from '../schema/audit.js';
import { users } from '../schema/auth.js';
import {
  cancellationReasons,
  cashCollections,
  cashSettlements,
  customerAddresses,
  customerIdentities,
  customerOperatingSites,
  customerPreferences,
  customerRestrictions,
  customers,
  receivableWriteoffReasons,
  receivableWriteoffs,
  siteReceivableSettings,
  deliveryRoutes,
  deliveryRuns,
  deliveryStops,
  domainEvents,
  geocodingCandidates,
  aiExecutions,
  geographicZones,
  neighborhoods,
  paymentMethods,
  geocodingRequests,
  labelBackgrounds,
  labelSettings,
  manualNotices,
  messageTemplates,
  operatingSiteOrderCounters,
  operatingSites,
  siteDeliverySettings,
  stockLots,
  siteGeocodingSettings,
  orderDietaryInstructions,
  labelPrints,
  orderItemSelections,
  orderItems,
  orderPaymentParts,
  orderRevisions,
  menuCatalogSettings,
  orders,
  orderStatusHistory,
  productFamilies,
  productSizes,
  productVariants,
  productionActuals,
  productionSnapshots,
  salesCycleSiteDates,
  salesCycles,
  surplusConfigs,
  surplusWriteoffs,
  productionStock,
  transferReconciliations,
  weeklyMenuItems,
  weeklyMenuOfferings,
  weeklyMenuPrices,
  weeklyMenus,
  kitchenSheets,
  type KitchenSheetOrder,
  customerTags,
  orderTags,
} from '../schema/index.js';
import { ilikeIgnoringAccents } from './accent-search.js';
import { findMergeCandidates, mergeCustomers } from './customer-merge.js';
import { assignOrderToRun, dropEmptyAutoRun, leaveRun, runLabel } from './delivery-runs.js';
import {
  getTag,
  listTags,
  replaceCustomerTags,
  replaceOrderTags,
  saveTag,
  tagAppliesToSite,
  type TagInput,
  tagsByCustomer,
  tagsByOrder,
} from './tags.js';
import {
  type PaymentPartInput,
  paymentPartsByOrder,
  rebalancePaymentParts,
  resolveParts,
  savePaymentParts,
  splitLabel,
  syncPaidFromParts,
} from './payment-parts.js';
import { PostgresAuditSink } from './postgres-audit-sink.js';
import {
  closedAndDeliveredSql,
  owedMinorSql,
  owingSql,
  receivableSql,
  upcomingSql,
} from './receivables-sql.js';
import { zoneLabelSql } from './zone-label-sql.js';
import { statsEvents } from './stats-events.js';
import { statsPeriods } from './stats-periods.js';

type DatabaseTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Lo que devuelve ubicar un domicilio (desde un pedido o desde el asistente de ubicaciones). */
export interface LocateAddressResult {
  addressId: string | null;
  candidates: {
    confidence: number;
    formattedAddress: string;
    id: string;
    latitude?: number;
    longitude?: number;
  }[];
  customerId: string;
  reason?: string;
  requestId: string | null;
  status: 'already_located' | 'failed' | 'located' | 'needs_zone' | 'no_match' | 'review';
  /** Con `needs_zone`: las zonas de la ciudad, para elegir una ahí mismo. */
  zones?: { displayName: string; id: string }[];
}

export interface OperationsContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

export interface CustomerInput {
  // Active scope. A customer is always created inside one operation (ADR-031).
  operatingSiteId?: string | null | undefined;
  addresses?: readonly CustomerAddressInput[] | undefined;
  displayName: string;
  email?: string | undefined;
  firstName?: string | undefined;
  identities?: readonly CustomerIdentityInput[] | undefined;
  internalNotes?: string | undefined;
  /** "NUEVO" a mano; sin esto (o null) se calcula por la cantidad de pedidos. */
  isNewOverride?: boolean | null | undefined;
  lastName?: string | undefined;
  phone?: string | undefined;
  restrictions?: readonly { reason: string; type: string }[] | undefined;
}

export interface CustomerIdentityInput {
  primary: boolean;
  source: string;
  type: string;
  value: string;
  verified: boolean;
}

export interface CustomerIdentityUpdateInput {
  active?: boolean | undefined;
  primary?: boolean | undefined;
  value?: string | undefined;
  verified?: boolean | undefined;
}

export interface CustomerAddressInput {
  accessNotes?: string | undefined;
  deliveryWindow?: string | undefined;
  // Mandatory operational anchor. The written locality may differ from the operation name.
  geographicZoneId: string;
  city?: string | undefined;
  geocodingStatus: string;
  label: string;
  latitude?: number | undefined;
  locationUrl?: string | undefined;
  longitude?: number | undefined;
  operationalZone?: string | undefined;
  primary: boolean;
  propertyType?: string | undefined;
  sector?: string | undefined;
  source: string;
  unit?: string | undefined;
  writtenAddress: string;
}

export interface CustomerAddressUpdateInput {
  accessNotes?: string | null | undefined;
  deliveryWindow?: string | null | undefined;
  active?: boolean | undefined;
  city?: string | null | undefined;
  geocodingStatus?: string | undefined;
  label?: string | undefined;
  latitude?: number | null | undefined;
  locationUrl?: string | null | undefined;
  longitude?: number | null | undefined;
  operationalZone?: string | null | undefined;
  primary?: boolean | undefined;
  propertyType?: string | null | undefined;
  sector?: string | null | undefined;
  source?: string | undefined;
  unit?: string | null | undefined;
  writtenAddress?: string | undefined;
}

export interface AddressGeocodingConfirmInput {
  candidateId?: string | undefined;
  city?: string | null | undefined;
  latitude?: number | undefined;
  locationUrl?: string | null | undefined;
  longitude?: number | undefined;
  operationalZone?: string | null | undefined;
  sector?: string | null | undefined;
  /** La dirección como la devolvió el geocodificador, cuando quien confirma la adopta. */
  writtenAddress?: string | undefined;
}

export interface CustomerUpdateInput {
  displayName?: string | undefined;
  /** "NUEVO" a mano; null vuelve al cálculo automático. */
  isNewOverride?: boolean | null | undefined;
  firstName?: string | null | undefined;
  internalNotes?: string | null | undefined;
  lastName?: string | null | undefined;
  status?: string | undefined;
}

export interface CustomerListInput {
  cursor?: string | undefined;
  operatingSiteId?: string | null | undefined;
  limit: number;
  search?: string | undefined;
  status?: string | undefined;
}

/** Clientes 2 (2026-11-07): la lista con orden, filtros y lo que cada cliente lleva pedido. */
export type CustomerBrowseSort = 'created' | 'last_order' | 'name' | 'orders' | 'spent';

export interface CustomerBrowseInput {
  inactiveWeeks?: number | undefined;
  isNew?: boolean | undefined;
  limit: number;
  neighborhoodId?: string | undefined;
  offset?: number | undefined;
  operatingSiteId?: string | null | undefined;
  search?: string | undefined;
  sort?: CustomerBrowseSort | undefined;
  status?: string | undefined;
  unlocated?: boolean | undefined;
  withDebt?: boolean | undefined;
  zoneId?: string | undefined;
}

export interface MessageTemplateInput {
  actionKey?: string | null | undefined;
  active: boolean;
  body: string;
  channel: string;
  displayName: string;
  key: string;
  scopeReferenceId?: string | null | undefined;
  scopeType: string;
  variables: readonly string[];
}

export interface MenuInput {
  alias: string;
  closeAt: string;
  offerings: readonly {
    composable?: boolean | undefined;
    description?: string | null | undefined;
    dishes: readonly string[];
    familyAbbreviation?: string | null | undefined;
    familyName: string;
    // Deliberate per-variety exception; omitted means the size price applies.
    overridePriceMinor?: number | undefined;
    sizeName: string;
  }[];
  openAt: string;
  partialKitchenCutoffAt: string;
  // One price per size for the whole week. Two varieties of the same size cost the same (ADR-030).
  prices: readonly {
    currency: string;
    mealsPerUnit: number;
    sizeName: string;
    unitPriceMinor: number;
  }[];
}

export type MenuDistributionMode = 'CREATE_MISSING' | 'UPDATE_UNCUSTOMIZED' | 'REPLACE';

export interface MenuDistributionInput {
  /** Required for REPLACE: it overwrites regional customisations. */
  confirmedReplace?: boolean | undefined;
  mode: MenuDistributionMode;
  operatingSiteIds: readonly string[];
}

export interface MenuDistributionResult {
  operatingSiteId: string;
  outcome: 'CREATED' | 'REFRESHED' | 'REPLACED' | 'SKIPPED_EXISTING' | 'SKIPPED_PUBLISHED';
  preservedCustomizations?: number;
  weeklyMenuId: string;
}

export interface OrderInput {
  customerId: string;
  // Active scope. Used only when no stored address supplies the zone; the zone always wins.
  operatingSiteId?: string | null | undefined;
  deliveryAddressId?: string | undefined;
  /** La zona del domicilio nuevo, si la dirección escrita todavía no está en la ficha del cliente. */
  geographicZoneId?: string | undefined;
  deliveryAddress: string;
  deliveryDate: string;
  /** Elegida a mano: se respeta aunque no sea día de reparto. */
  deliveryDateIsCustom?: boolean | undefined;
  deliveryLocationUrl?: string | undefined;
  dietaryInstructions: readonly string[];
  initialStatus?: 'DRAFT' | 'CONFIRMED' | undefined;
  items: readonly {
    offeringId: string;
    quantityUnits: number;
    selectedDishNames?: readonly string[] | undefined;
    selectedDishes?: readonly { dishName: string; familyName: string }[] | undefined;
    /** Del stock de un período anterior: el lote del que sale (STOCK_LOTS_PLAN.md). */
    stockLotId?: string | undefined;
  }[];
  menuId: string;
  notes?: string | undefined;
  deliveryAddressLine2?: string | undefined;
  deliveryDayText?: string | undefined;
  deliveryTimeSlot?: string | undefined;
  paymentExpectation: string;
  /** Pago dividido (2026-11-17): dos o más partes; la última se lleva lo que falta. */
  paymentParts?: readonly PaymentPartInput[] | undefined;
  source: string;
  /**
   * Exige los platos del tamaño en cada Intuitivo: el formulario público y los importadores, donde
   * una lista corta es un plato que no se leyó y no una decisión (2026-12-16).
   */
  requireFullComposition?: boolean | undefined;
  /** "<tanda>:<fila>" de una importación: el mismo pedido no se crea dos veces. */
  importKey?: string | undefined;
}

export interface OrderUpdateInput {
  /** Cambiar cliente: el pedido pasa a otro cliente con sus platos, período y precio. */
  customerId?: string | undefined;
  deliveryAddress?: string | undefined;
  deliveryAddressId?: string | null | undefined;
  deliveryDate?: string | undefined;
  deliveryLocationUrl?: string | null | undefined;
  dietaryInstructions?: readonly string[] | undefined;
  items?:
    | readonly {
        offeringId: string;
        quantityUnits: number;
        selectedDishNames?: readonly string[] | undefined;
        selectedDishes?: readonly { dishName: string; familyName: string }[] | undefined;
        /** Del stock de un período anterior: el lote del que sale (STOCK_LOTS_PLAN.md). */
        stockLotId?: string | undefined;
      }[]
    | undefined;
  notes?: string | null | undefined;
  deliveryAddressLine2?: string | null | undefined;
  deliveryDayText?: string | null | undefined;
  deliveryTimeSlot?: string | null | undefined;
  paymentExpectation?: string | undefined;
  /** Pago dividido (2026-11-17): las partes, o null para volver a un solo medio. */
  paymentParts?: readonly PaymentPartInput[] | null | undefined;
  reason?: string | undefined;
}

export interface OrderListInput {
  cursor?: string | undefined;
  // Null means the consolidated global view; a value restricts to one operation (ADR-028).
  operatingSiteId?: string | null | undefined;
  customerId?: string | undefined;
  cycleId?: string | undefined;
  from?: string | undefined;
  limit: number;
  search?: string | undefined;
  // "delivery": por fecha de entrega (la más temprana primero); si no, por carga, lo más nuevo arriba.
  sort?: 'created' | 'delivery' | undefined;
  status?: OrderStatus | undefined;
  // Varios estados a la vez: "pendientes de acción" son tres, y filtrarlos después de paginar
  // dejaba páginas enteras vacías.
  statuses?: readonly OrderStatus[] | undefined;
  to?: string | undefined;
  zone?: string | undefined;
}

interface ResolvedOrderItem {
  currency: string;
  dishSelections: readonly string[];
  /** El plato exacto de cada elegido, en el mismo orden. Null: el nombre estaba en dos menús. */
  dishSources: readonly ({
    familyName: string | null;
    menuItemId: string | null;
    slot: number | null;
  } | null)[];
  offeringId: string;
  productNameSnapshot: string;
  productVariantId: string;
  quantityUnits: number;
  /** El lote de stock de un período anterior del que sale la vianda (STOCK_LOTS_PLAN.md). */
  stockLotId: string | null;
  totalMinor: number;
  unitPriceMinor: number;
  variantSnapshot: string;
}

/** "Menú Nuevo Keto" y "NUEVO KETO" son la misma variedad: sin acentos, sin "Menú", sin signos. */
/**
 * La zona de un pedido para las planillas: la "Zona" que se escribe en el pedido
 * (`deliveryDayText`) y, si no hay, la del domicilio. Las exportaciones leían sólo la del domicilio,
 * que casi nunca está cargada, y la columna salía vacía (reportado 2026-11-07). Es la misma regla
 * que la columna Zona de Pedidos (`zoneOf` en `orderColumns.tsx`).
 */
function zoneOfOrder(order: {
  deliveryDayText: string | null;
  deliveryZone: string | null;
}): string | null {
  return order.deliveryDayText?.trim() || order.deliveryZone?.trim() || null;
}

/**
 * La zona del domicilio: la zona geográfica a la que pertenece (Neuquén Centro, Plottier, CABA…) y,
 * sólo si no tiene, el texto libre de antes de las zonas geográficas (`operational_zone`).
 *
 * Se leía únicamente ese texto viejo, que en Valle está vacío: la zona se asigna al importar la base
 * y vive en `geographic_zone_id`, así que la columna Zona de Pedidos salía en "—" (2026-11-18).
 * Pide el `leftJoin` de `geographicZones` sobre el domicilio del pedido. Con nombre corto (2026-12-05)
 * se ve el corto: es lo que lee el equipo.
 */
const addressZone = sql<
  string | null
>`coalesce(nullif(trim(${geographicZones.shortName}), ''), ${geographicZones.displayName}, nullif(trim(${customerAddresses.operationalZone}), ''))`;

function sameFamily(left: string, right: string): boolean {
  const key = (value: string) =>
    value
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLocaleLowerCase('es-AR')
      .replace(/^menu\s+/, '')
      .replace(/[^a-z0-9]/g, '');
  return key(left) === key(right);
}

/** "400" y "400 g" son el mismo tamaño. */
function sameSize(left: string, right: string): boolean {
  const digits = (value: string) => /\d+/.exec(value)?.[0] ?? value.trim();
  return digits(left) === digits(right);
}

const LOT_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
/** Hasta cuántos meses atrás se puede cargar a mano un Intuitivo al stock (2026-10-27). */
export const PAST_INTUITIVO_MONTHS = 4;

/**
 * Si el cliente es "NUEVO": lo que se marcó a mano, o, si no, que tenga a lo sumo un pedido no
 * cancelado (el que se está tomando). Es para mandarle las recomendaciones de la primera compra.
 */
export function isNewCustomer(override: boolean | null, activeOrders: number): boolean {
  return override ?? activeOrders <= 1;
}

/**
 * Si un pedido sale como "NUEVO" (2026-11-01): ser nuevo vale sólo en el período en que el cliente
 * entró, no para siempre. Gana lo marcado en el pedido; si no, un cliente marcado "no es nuevo" no
 * lo es nunca; si no, es nuevo el pedido de su primer período con un pedido no cancelado. En el
 * período siguiente deja de serlo solo.
 */
export function isNewOrder(input: {
  customerOverride: boolean | null;
  inFirstPeriod: boolean;
  orderOverride: boolean | null;
}): boolean {
  if (input.orderOverride !== null) return input.orderOverride;
  if (input.customerOverride === false) return false;
  return input.inFirstPeriod;
}

/**
 * Los pedidos del cliente STOCK no son ventas: no generan deuda ni cuentan en las estadísticas
 * (2026-10-21). Es el mismo criterio del script de conversión del stock: un cliente llamado "STOCK".
 */
const notStockCustomer = sql`${orders.customerId} not in (select id from customers where upper(trim(display_name)) = 'STOCK')`;

/** Si el medio de pago del pedido es efectivo: el catálogo manda; sin renglón, por el nombre. */
const orderIsCash = sql<boolean>`coalesce((select pm.is_cash from payment_methods pm where lower(pm.display_name) = lower(${orders.paymentExpectation}) or lower(pm.code) = lower(${orders.paymentExpectation}) limit 1), lower(${orders.paymentExpectation}) like '%efectivo%')`;

/** Para deshacer una transacción a propósito: una vista previa calcula todo y no guarda nada. */
class PreviewRollback extends Error {}

export class OperationsNotFoundError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'OperationsNotFoundError';
  }
}

export class OperationsConflictError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'OperationsConflictError';
  }
}

/**
 * Los campos que una etiqueta puede llevar, además del nombre —que va siempre—.
 *
 * El catálogo vive acá y no en la base: es lo que sabe qué campos existen, así que también es lo
 * que tiene que decidir qué hacer con una elección guardada que ya no corresponde a ninguno.
 */

const LABEL_DEFAULT_FIELDS = ['tamano', 'numero'] as const;

const LABEL_SETTINGS_FALLBACK = {
  alignment: 'center',
  backgroundImageUrl: null,
  customPhrase: null,
  fontFamily: 'system',
  fontScale: 100,
  hideSurname: false,
  id: null,
  labelGapMm: 4,
  layout: 'clasica',
  logoHeightMm: 10,
  logoPaddingBottomMm: 2,
  nameOnlyForComposable: false,
  onePerDish: false,
  labelsPerPage: 8,
  sheetHeightMm: 297,
  sheetMarginMm: 12,
  sheetWidthMm: 210,
  showBorders: true,
  showCutLines: true,
  showLogo: true,
  kitchenMode: false,
  showSize: false,
  intuitivoCustomerName: true,
  updatedAt: null,
  updatedByUserId: null,
  uppercaseName: false,
  showCustomerName: true,
  nameScale: 100,
  namePosition: 'arriba',
  productionWeekday: 4,
  productionWeekOffset: 0,
} as const;

/**
 * Un campo guardado que ya no existe se ignora en vez de romper la impresión.
 *
 * Se respeta el orden guardado, que es el orden en que se imprimen; una lista vacía es una elección
 * válida —sólo el nombre— y no se rellena con los valores por defecto.
 */
function parseLabelFields(stored: string | null | undefined): string[] {
  if (stored === null || stored === undefined) return [...LABEL_DEFAULT_FIELDS];
  return stored
    .split(',')
    .map((field) => field.trim())
    .filter((field) => (LABEL_FIELDS as readonly string[]).includes(field));
}

function catalogCode(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Los valores con los que se rellena una plantilla de aviso.
 *
 * Nombres con punto, como los que ya usa `extractTemplateVariables`: una plantilla se edita desde
 * el panel y `{{ pedido.numero }}` se entiende sin manual. Lo que no tiene valor se omite del
 * objeto en lugar de ir como cadena vacía, porque `renderTemplate` borra el renglón entero cuando
 * una variable no resuelve y eso sólo funciona si falta de verdad.
 *
 * Catálogo cerrado a propósito. Una plantilla con una variable que no está acá la deja sin
 * reemplazar, así que la lista es también la documentación de lo que se puede escribir.
 */
function templateValuesFor(order: {
  customer: { displayName: string };
  deliveryDate: string | null;
  deliveryWindow?: string | null;
  deliveryZone: string | null;
  items: readonly { productName: string; quantityUnits: number; variantName: string | null }[];
  operatingSiteName: string | null;
  paymentExpectation: string | null;
  publicNumber: string;
  totalMinor: number;
}): Record<string, string> {
  const valores: Record<string, string> = {
    'cliente.nombre': order.customer.displayName,
    'pedido.numero': order.publicNumber,
    // En pesos y no en centavos: el mensaje lo lee un cliente, no una planilla.
    'pedido.total': `$ ${(order.totalMinor / 100).toLocaleString('es-AR')}`,
  };
  if (order.deliveryDate) {
    valores['pedido.fecha'] = new Date(`${order.deliveryDate}T12:00:00-03:00`).toLocaleDateString(
      'es-AR',
      { day: 'numeric', month: 'long', weekday: 'long' },
    );
  }
  if (order.items.length > 0) {
    valores['pedido.menu'] = order.items
      .map((item) =>
        [
          item.quantityUnits > 1 ? `${String(item.quantityUnits)}× ` : '',
          item.productName,
          item.variantName ? ` ${item.variantName}` : '',
        ].join(''),
      )
      .join(', ');
  }
  if (order.paymentExpectation) valores['pedido.pago'] = order.paymentExpectation;
  if (order.deliveryZone) valores['reparto.zona'] = order.deliveryZone;
  if (order.deliveryWindow) valores['reparto.ventana'] = order.deliveryWindow;
  if (order.operatingSiteName) valores['ciudad'] = order.operatingSiteName;
  return valores;
}

function auditActor(context: OperationsContext) {
  return context.actorUserId
    ? ({ type: 'user' as const, userId: context.actorUserId } as const)
    : ({ type: 'system' as const } as const);
}

interface SurplusRow {
  bajaMerma: number;
  disponible: number;
  excedenteEfectivo: number;
  demandaConfirmada: number;
  familyName: string;
  produccionPlanificada: number;
  produccionReal: number | null;
  /** El stock para la venta cargado para el período (STOCK_PLAN.md). */
  stockPlanificado: number;
  /** El sobrante ya cocinado de un período anterior: se vende, no se cocina. */
  sobrante: number;
  variantName: string;
  vendidoOportunidad: number;
}

/** Una fila de stock o de bajas, con su ciudad (null: anterior a la migración 0077). */
interface SiteScopedRow {
  familyName: string;
  operatingSiteId: string | null;
  variantName: string;
}

// A JSON tuple is a safe map key regardless of what characters a family or variant name contains,
// unlike a joined string that would need to guess a separator that never collides.
function surplusKey(familyName: string, variantName: string): string {
  return JSON.stringify([familyName, variantName]);
}

function parseSurplusKey(key: string): [string, string] {
  return JSON.parse(key) as [string, string];
}

// A 'final' snapshot carries the delta against the 'partial' one taken earlier in the same cycle
// (Martes 20:00 vs Miércoles 19:00). Compared by (family, variant) so a variety that only appeared
// in one of the two snapshots still shows up, with the missing side treated as zero.
function computeProductionDelta(
  previousBase: readonly { familyName: string; quantityUnits: number; variantName: string }[],
  currentBase: readonly { familyName: string; quantityUnits: number; variantName: string }[],
): { deltaUnits: number; familyName: string; quantityUnits: number; variantName: string }[] {
  const previousMap = new Map(
    previousBase.map((line) => [surplusKey(line.familyName, line.variantName), line.quantityUnits]),
  );
  const currentMap = new Map(
    currentBase.map((line) => [surplusKey(line.familyName, line.variantName), line.quantityUnits]),
  );
  const keys = new Set([...previousMap.keys(), ...currentMap.keys()]);
  return [...keys]
    .map((key) => {
      const [familyName, variantName] = parseSurplusKey(key);
      const before = previousMap.get(key) ?? 0;
      const after = currentMap.get(key) ?? 0;
      return { deltaUnits: after - before, familyName, quantityUnits: after, variantName };
    })
    .sort(compareProducts);
}

// Drizzle wraps a failed query in its own DrizzleQueryError, with the actual driver error (the one
// carrying the Postgres error code) nested under `.cause` — not on the thrown error itself. This
// checked only the top-level `.code`, so it never actually matched a real unique-violation and
// every duplicate (e.g. two menus with the same alias — sales_cycles_alias_unique) fell through to
// an unhandled exception and a generic 500, instead of the friendly conflict message below.
interface PgConflictInfo {
  code?: string;
  // postgres.js lo llama `constraint_name`; el protocolo de PGlite (los tests), `constraint`.
  constraint?: string;
  constraint_name?: string;
}

function postgresConflictInfo(error: unknown): PgConflictInfo | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('code' in error && typeof error.code === 'string') return error as PgConflictInfo;
  if ('cause' in error) return postgresConflictInfo(error.cause);
  return undefined;
}

// Named per-constraint messages for the conflicts an operator can actually act on by changing one
// field — a generic "algo ya existe" doesn't say what to change. Anything not listed here still
// gets the safe generic fallback rather than leaking the raw constraint name.
const CONFLICT_MESSAGES_BY_CONSTRAINT: Record<string, string> = {
  sales_cycles_alias_unique: 'Ya existe una semana con ese alias — elegí uno distinto.',
  tags_name_unique: 'Ya hay un tag con ese nombre.',
  receivable_writeoff_reasons_label_unique: 'Ya hay un motivo con ese nombre.',
  // Puede ser de un cliente archivado, que ya no sale en las listas.
  customer_identities_active_value_unique:
    'Ese teléfono o correo ya es de otro cliente. Si no lo encontrás, puede estar archivado: pedile a quien administra que lo reactive.',
};

function translateDatabaseConflict(error: unknown): never {
  const pg = postgresConflictInfo(error);
  if (pg?.code === '23505') {
    throw new OperationsConflictError(
      CONFLICT_MESSAGES_BY_CONSTRAINT[pg.constraint_name ?? pg.constraint ?? ''] ??
        'Ya existe un registro con esos datos únicos.',
    );
  }
  throw error;
}

async function appendDomainEvent(
  transaction: DatabaseTransaction,
  input: {
    aggregateId: string;
    aggregateType: string;
    correlationId: string;
    name: string;
    payload: Record<string, string>;
  },
) {
  await transaction.insert(domainEvents).values({
    aggregateId: input.aggregateId,
    aggregateType: input.aggregateType,
    correlationId: input.correlationId,
    name: input.name,
    payload: input.payload,
  });
}

interface GeoPoint {
  latitude: number;
  longitude: number;
}

interface CityArea {
  /** Las localidades de una región; null cuando la ciudad es un punto con su radio. */
  localities: (GeoPoint & { name: string })[] | null;
  origin: GeoPoint;
  radiusKm: number;
}

function isInCity(area: CityArea, point: GeoPoint): boolean {
  return area.localities
    ? area.localities.some((locality) => distanceKm(locality, point) <= LOCALITY_RADIUS_KM)
    : distanceKm(area.origin, point) <= area.radiusKm;
}

function plainWords(text: string): string {
  return ` ${text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
}

/**
 * En qué localidad de una región queda un domicilio, si algo lo dice: la dirección, su segunda
 * línea, la ciudad cargada o el nombre de la zona (2026-11-11). "General Roca" también se reconoce
 * como "Roca" y "General Fernández Oro" como "Fernández Oro". Si nombran a más de una se descartan
 * las que son también nombre de provincia ("Plottier, Neuquén" es Plottier); si sigue habiendo más de
 * una, o ninguna, no se sabe.
 */
export function localityOfAddress<T extends { name: string }>(
  localities: readonly T[],
  texts: readonly (string | null | undefined)[],
): T | null {
  const haystack = plainWords(texts.filter(Boolean).join(' '));
  const forms = (name: string) => {
    const full = plainWords(name).trim();
    const short = full.replace(/^(general|gral) /, '');
    return [...new Set([full, short])].filter((form) => form.length >= 4);
  };
  const named = localities.filter((locality) =>
    forms(locality.name).some((form) => haystack.includes(` ${form} `)),
  );
  if (named.length <= 1) return named[0] ?? null;
  const PROVINCES = new Set(['neuquen', 'rio negro', 'mendoza', 'cordoba', 'buenos aires']);
  const specific = named.filter((locality) => !PROVINCES.has(plainWords(locality.name).trim()));
  return specific.length === 1 ? (specific[0] ?? null) : null;
}

/** La planilla que se guarda al cerrar un período: la que se muestra mientras siga cerrado. */
const CLOSING_SHEET_FORMAT = 'cierre';

/** Las tres fechas de una semana. */
interface CycleDates {
  closeAt: Date;
  openAt: Date;
  partialKitchenCutoffAt: Date;
}
const CYCLE_DATE_FIELDS = ['openAt', 'partialKitchenCutoffAt', 'closeAt'] as const;
type CycleDateField = (typeof CYCLE_DATE_FIELDS)[number];
type OwnCycleDates = { [Field in CycleDateField]: Date | null };

/**
 * Las fechas de una semana en una ciudad (2026-11-16): las propias de la ciudad y, donde no tiene,
 * las de la semana. `ownDates` dice cuáles difieren de las de la semana, para avisarlo.
 */
function withSiteDates(week: CycleDates, own: OwnCycleDates | undefined) {
  const dates: CycleDates = {
    closeAt: own?.closeAt ?? week.closeAt,
    openAt: own?.openAt ?? week.openAt,
    partialKitchenCutoffAt: own?.partialKitchenCutoffAt ?? week.partialKitchenCutoffAt,
  };
  const ownDates = CYCLE_DATE_FIELDS.filter(
    (field) => dates[field].getTime() !== week[field].getTime(),
  );
  return { dates, ownDates };
}

const siteDatesKey = (cycleId: string, siteId: string) => `${cycleId}|${siteId}`;

const OUTSIDE_CITY_REASON =
  'Sólo encontró lugares lejos de la ciudad (de otras zonas o provincias). Pegá la ubicación de Google Maps o corregí la dirección.';
const CITY_UNKNOWN_REASON =
  'No sabemos dónde queda esta ciudad y no vamos a buscar en todo el país. Cargá su "Referencia de la ciudad" en Ajustes de direcciones (por ejemplo "Cipolletti, Río Negro") o pegá la ubicación de Google Maps.';

export class PostgresOperationsService {
  public constructor(
    private readonly database: Database,
    private readonly geocodingProvider: GeocodingProvider,
    /** Dónde queda una ciudad sin origen cargado, por su nombre. */
    private readonly placeFinder: PlaceFinder | null = null,
  ) {}

  public async listCustomers(input: CustomerListInput, includeSensitive: boolean) {
    // A customer keeps one global CRM identity and belongs to an operation through an explicit
    // membership, so scoping filters by membership rather than by a column on the customer.
    const scopeConditions = input.operatingSiteId
      ? [
          inArray(
            customers.id,
            this.database
              .select({ id: customerOperatingSites.customerId })
              .from(customerOperatingSites)
              .where(
                and(
                  eq(customerOperatingSites.operatingSiteId, input.operatingSiteId),
                  eq(customerOperatingSites.status, 'active'),
                ),
              ),
          ),
        ]
      : [];
    const conditions = [
      ...scopeConditions,
      ...(input.cursor ? [gt(customers.id, input.cursor)] : []),
      // Los archivados no salen en las listas (2026-11-05): sólo pidiéndolos por estado.
      ...(input.status ? [eq(customers.status, input.status)] : [ne(customers.status, 'archived')]),
      ...(input.search ? [ilikeIgnoringAccents(customers.displayName, input.search)] : []),
    ];
    let rows = await this.database
      .select({
        createdAt: customers.createdAt,
        displayName: customers.displayName,
        id: customers.id,
        status: customers.status,
      })
      .from(customers)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(customers.id))
      .limit(input.limit + 1);

    if (input.search && includeSensitive) {
      const phoneSearchKey = /^[\d\s+().-]+$/.test(input.search)
        ? argentinePhoneKey(input.search)
        : null;
      const matchingIdentities = await this.database
        .select({ customerId: customerIdentities.customerId })
        .from(customerIdentities)
        .where(
          and(
            or(
              ilike(customerIdentities.valueNormalized, `%${input.search.toLowerCase()}%`),
              /*
               * Un teléfono escrito como lo escribe una persona —"(011) 15 5555-0101"— no aparece
               * tal cual en el valor guardado ("+5491155550101"). Si lo buscado parece un
               * teléfono, se busca también por su clave de diez dígitos.
               */
              ...(phoneSearchKey
                ? [ilike(customerIdentities.valueNormalized, `%${phoneSearchKey}%`)]
                : []),
            ),
            eq(customerIdentities.active, true),
          ),
        )
        .limit(input.limit + 1);
      const identityCustomerIds = matchingIdentities.map(({ customerId }) => customerId);
      if (identityCustomerIds.length > 0) {
        const identityRows = await this.database
          .select({
            createdAt: customers.createdAt,
            displayName: customers.displayName,
            id: customers.id,
            status: customers.status,
          })
          .from(customers)
          .where(
            and(
              inArray(customers.id, identityCustomerIds),
              // Contact search must respect the same scope as the name search above.
              ...scopeConditions,
              ...(input.cursor ? [gt(customers.id, input.cursor)] : []),
              ...(input.status
                ? [eq(customers.status, input.status)]
                : [ne(customers.status, 'archived')]),
            ),
          );
        rows = [...new Map([...rows, ...identityRows].map((row) => [row.id, row])).values()]
          .sort((left, right) => left.id.localeCompare(right.id))
          .slice(0, input.limit + 1);
      }
    }

    const hasMore = rows.length > input.limit;
    const pageRows = hasMore ? rows.slice(0, input.limit) : rows;

    /*
     * Cuántos clientes hay en total (2026-11-07): la lista decía "100 clientes (hay más)" y no
     * había forma de saber el padrón. Sólo en la primera página y sin búsqueda —con búsqueda,
     * los que coinciden por contacto se suman aparte y el número no sería exacto—; sin más
     * páginas, el total es lo que vino.
     */
    let total: number | null = hasMore ? null : pageRows.length;
    if (hasMore && !input.cursor && !input.search) {
      const [counted] = await this.database
        .select({ count: sql<number>`count(*)::int` })
        .from(customers)
        .where(
          and(
            ...scopeConditions,
            ...(input.status
              ? [eq(customers.status, input.status)]
              : [ne(customers.status, 'archived')]),
          ),
        );
      total = counted?.count ?? null;
    }
    if (input.cursor && !hasMore) total = null;

    if (!includeSensitive || pageRows.length === 0) {
      return {
        items: pageRows,
        nextCursor: hasMore ? (pageRows.at(-1)?.id ?? null) : null,
        total,
      };
    }

    const identities = await this.database
      .select({
        customerId: customerIdentities.customerId,
        type: customerIdentities.type,
        value: customerIdentities.valueDisplay,
      })
      .from(customerIdentities)
      .where(
        and(
          inArray(
            customerIdentities.customerId,
            pageRows.map(({ id }) => id),
          ),
          eq(customerIdentities.active, true),
        ),
      );

    return {
      items: pageRows.map((row) => ({
        ...row,
        email:
          identities.find((identity) => identity.customerId === row.id && identity.type === 'email')
            ?.value ?? null,
        phone:
          identities.find((identity) => identity.customerId === row.id && identity.type === 'phone')
            ?.value ?? null,
        whatsapp:
          identities.find(
            (identity) => identity.customerId === row.id && identity.type === 'whatsapp',
          )?.value ?? null,
      })),
      nextCursor: hasMore ? (pageRows.at(-1)?.id ?? null) : null,
      total,
    };
  }

  /*
   * La lista de Clientes 2 (2026-11-07): ordenable por nombre, último pedido, cantidad, gastado o
   * alta, con filtros (zona, barrio, nuevos, con deuda, dormidos, sin ubicar) y, por fila, lo que
   * cada cliente lleva pedido. Con otro orden que el id el cursor no sirve, así que pagina por
   * desplazamiento. La búsqueda por contacto va en la misma consulta, así el total es exacto.
   * `listCustomers` queda para la exportación y quien pagina por cursor.
   *
   * Los números salen de los pedidos no cancelados (de la ciudad elegida, si hay una); la deuda,
   * como en Por cobrar: no cobrados, con monto, de períodos cerrados.
   */
  public async browseCustomers(input: CustomerBrowseInput, includeSensitive: boolean) {
    const site = input.operatingSiteId ?? null;
    const live = sql`o.customer_id = ${customers.id} and o.status <> 'CANCELLED'${
      site ? sql` and o.operating_site_id = ${site}` : sql``
    }`;
    const orderCount = sql<number>`(select count(*)::int from orders o where ${live})`;
    const lastOrderDate = sql<
      string | null
    >`(select max(o.delivery_date)::text from orders o where ${live})`;
    const spentMinor = sql<number>`(select coalesce(sum(o.total_minor), 0)::float8 from orders o where ${live})`;
    // La misma definición que Por cobrar (NO_COBRADOS_PLAN.md §3.1).
    const debtMinor = sql<number>`(select coalesce(sum(${owedMinorSql('o')}), 0)::float8 from orders o where ${live} and ${receivableSql('o')})`;
    const currency = sql<string | null>`(select max(o.currency) from orders o where ${live})`;
    const isNew = sql<boolean>`coalesce(${customers.isNewOverride}, ${orderCount} <= 1)`;
    const activeAddress = (condition: SQL) =>
      sql`exists (select 1 from customer_addresses a where a.customer_id = ${customers.id} and a.active and ${condition})`;

    const conditions: SQL[] = [
      ...(site
        ? [
            inArray(
              customers.id,
              this.database
                .select({ id: customerOperatingSites.customerId })
                .from(customerOperatingSites)
                .where(
                  and(
                    eq(customerOperatingSites.operatingSiteId, site),
                    eq(customerOperatingSites.status, 'active'),
                  ),
                ),
            ),
          ]
        : []),
      input.status ? eq(customers.status, input.status) : ne(customers.status, 'archived'),
    ];
    if (input.search) {
      const byName = ilikeIgnoringAccents(customers.displayName, input.search);
      if (includeSensitive) {
        const phoneKey = /^[\d\s+().-]+$/.test(input.search)
          ? argentinePhoneKey(input.search)
          : null;
        const like = `%${input.search.toLowerCase()}%`;
        conditions.push(
          or(
            byName,
            sql`exists (select 1 from customer_identities i where i.customer_id = ${customers.id} and i.active and (i.value_normalized ilike ${like}${
              phoneKey ? sql` or i.value_normalized ilike ${`%${phoneKey}%`}` : sql``
            }))`,
          ) ?? byName,
        );
      } else conditions.push(byName);
    }
    if (input.zoneId) conditions.push(activeAddress(sql`a.geographic_zone_id = ${input.zoneId}`));
    if (input.neighborhoodId)
      conditions.push(activeAddress(sql`a.neighborhood_id = ${input.neighborhoodId}`));
    if (input.unlocated) conditions.push(activeAddress(sql`a.latitude is null`));
    if (input.isNew !== undefined) conditions.push(input.isNew ? isNew : sql`not ${isNew}`);
    if (input.withDebt) conditions.push(sql`${debtMinor} > 0`);
    // Dormidos: pidieron alguna vez y no en las últimas N semanas.
    if (input.inactiveWeeks)
      conditions.push(sql`${lastOrderDate}::date < current_date - ${input.inactiveWeeks * 7}::int`);

    const byName = sql`lower(translate(${customers.displayName}, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'))`;
    const order = {
      created: [sql`${customers.createdAt} desc`],
      last_order: [sql`${lastOrderDate} desc nulls last`],
      name: [],
      orders: [sql`${orderCount} desc`],
      spent: [sql`${spentMinor} desc`],
    }[input.sort ?? 'name'];
    const offset = input.offset ?? 0;
    const where = and(...conditions);

    const rows = await this.database
      .select({
        createdAt: customers.createdAt,
        currency,
        debtMinor,
        displayName: customers.displayName,
        id: customers.id,
        isNew,
        lastOrderDate,
        orderCount,
        spentMinor,
        status: customers.status,
      })
      .from(customers)
      .where(where)
      .orderBy(...order, sql`${byName} asc`, asc(customers.id))
      .limit(input.limit + 1)
      .offset(offset);
    const hasMore = rows.length > input.limit;
    const pageRows = hasMore ? rows.slice(0, input.limit) : rows;

    let total: number | null = hasMore ? null : offset + pageRows.length;
    if (hasMore && offset === 0) {
      const [counted] = await this.database
        .select({ count: sql<number>`count(*)::int` })
        .from(customers)
        .where(where);
      total = counted?.count ?? null;
    }

    const ids = pageRows.map(({ id }) => id);
    const [addressRows, identities] = await Promise.all([
      ids.length === 0
        ? []
        : this.database
            .select({
              createdAt: customerAddresses.createdAt,
              customerId: customerAddresses.customerId,
              latitude: customerAddresses.latitude,
              neighborhoodName: neighborhoods.displayName,
              primary: customerAddresses.primary,
              siteId: geographicZones.operatingSiteId,
              siteName: operatingSites.displayName,
              writtenAddress: customerAddresses.writtenAddress,
              zoneName: zoneLabelSql(),
            })
            .from(customerAddresses)
            .leftJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
            .leftJoin(operatingSites, eq(operatingSites.id, geographicZones.operatingSiteId))
            .leftJoin(neighborhoods, eq(neighborhoods.id, customerAddresses.neighborhoodId))
            .where(
              and(inArray(customerAddresses.customerId, ids), eq(customerAddresses.active, true)),
            ),
      ids.length === 0 || !includeSensitive
        ? []
        : this.database
            .select({
              customerId: customerIdentities.customerId,
              type: customerIdentities.type,
              value: customerIdentities.valueDisplay,
            })
            .from(customerIdentities)
            .where(
              and(inArray(customerIdentities.customerId, ids), eq(customerIdentities.active, true)),
            ),
    ]);

    return {
      items: pageRows.map((row) => {
        const addresses = addressRows.filter((address) => address.customerId === row.id);
        // El principal manda; con una ciudad elegida, primero los domicilios de esa ciudad.
        const main = [...addresses].sort(
          (left, right) =>
            Number(right.siteId === site) - Number(left.siteId === site) ||
            Number(right.primary) - Number(left.primary) ||
            right.createdAt.getTime() - left.createdAt.getTime(),
        )[0];
        const contact = (type: string) =>
          identities.find((identity) => identity.customerId === row.id && identity.type === type)
            ?.value ?? null;
        return {
          ...row,
          debtMinor: Number(row.debtMinor),
          email: includeSensitive ? contact('email') : undefined,
          located:
            addresses.length === 0 ? null : addresses.every((address) => address.latitude !== null),
          neighborhoodName: main?.neighborhoodName ?? null,
          phone: includeSensitive ? contact('phone') : undefined,
          primaryAddress: includeSensitive ? (main?.writtenAddress ?? null) : null,
          siteName: main?.siteName ?? null,
          spentMinor: Number(row.spentMinor),
          whatsapp: includeSensitive ? contact('whatsapp') : undefined,
          zoneName: main?.zoneName ?? null,
        };
      }),
      nextCursor: null,
      nextOffset: hasMore ? offset + pageRows.length : null,
      total,
    };
  }

  public async getCustomer(customerId: string, includeSensitive: boolean) {
    const [customer] = await this.database
      .select({
        createdAt: customers.createdAt,
        displayName: customers.displayName,
        firstName: customers.firstName,
        id: customers.id,
        internalNotes: customers.internalNotes,
        isNewOverride: customers.isNewOverride,
        lastName: customers.lastName,
        status: customers.status,
        updatedAt: customers.updatedAt,
      })
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1);
    if (!customer) throw new OperationsNotFoundError('No se encontró el cliente');
    const [activeOrders] = await this.database
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(eq(orders.customerId, customerId), ne(orders.status, 'CANCELLED')));
    const newness = {
      isNew: isNewCustomer(customer.isNewOverride, activeOrders?.count ?? 0),
      isNewOverride: customer.isNewOverride,
      // Sus tags (2026-11-28): viajan con "nuevo" porque las dos ramas de la respuesta los llevan.
      tags: (await tagsByCustomer(this.database, [customerId])).get(customerId) ?? [],
    };

    const orderRows = await this.database
      .select({
        createdAt: orders.createdAt,
        currency: orders.currency,
        cycleAlias: salesCycles.alias,
        deliveryAddress: orders.deliveryAddressSnapshot,
        deliveryAddressId: orders.deliveryAddressId,
        deliveryDate: orders.deliveryDate,
        id: orders.id,
        publicNumber: orders.publicNumber,
        source: orders.source,
        status: orders.status,
        totalMinor: orders.totalMinor,
      })
      .from(orders)
      .leftJoin(salesCycles, eq(salesCycles.id, orders.salesCycleId))
      .where(eq(orders.customerId, customerId))
      .orderBy(desc(orders.createdAt))
      .limit(100);
    /*
     * Qué llevó cada pedido, para la ficha: las variedades con su cantidad y, en un Intuitivo, los
     * platos que eligió. Sin esto, el historial era una lista de números y montos.
     */
    const orderIds = orderRows.map((order) => order.id);
    const itemRows =
      orderIds.length === 0
        ? []
        : await this.database
            .select({
              familyName: orderItems.productNameSnapshot,
              id: orderItems.id,
              orderId: orderItems.orderId,
              quantityUnits: orderItems.quantityUnits,
              variantName: orderItems.variantSnapshot,
            })
            .from(orderItems)
            .where(inArray(orderItems.orderId, orderIds))
            .orderBy(asc(orderItems.createdAt));
    const selectionRows =
      itemRows.length === 0
        ? []
        : await this.database
            .select({
              dishName: orderItemSelections.dishNameSnapshot,
              orderItemId: orderItemSelections.orderItemId,
            })
            .from(orderItemSelections)
            .where(
              inArray(
                orderItemSelections.orderItemId,
                itemRows.map((item) => item.id),
              ),
            )
            .orderBy(asc(orderItemSelections.slot));
    const dishesByItem = new Map<string, string[]>();
    for (const selection of selectionRows) {
      const list = dishesByItem.get(selection.orderItemId) ?? [];
      list.push(selection.dishName);
      dishesByItem.set(selection.orderItemId, list);
    }
    const customerOrders = orderRows.map(({ deliveryAddress, deliveryAddressId, ...order }) => ({
      ...order,
      // La dirección de un pedido que no quedó guardada en la ficha. Es un dato sensible.
      unsavedAddress: includeSensitive && !deliveryAddressId ? deliveryAddress : null,
      items: itemRows
        .filter((item) => item.orderId === order.id)
        .map((item) => ({
          dishes: dishesByItem.get(item.id) ?? [],
          familyName: item.familyName,
          quantityUnits: item.quantityUnits,
          variantName: item.variantName,
        })),
    }));

    if (!includeSensitive) {
      return {
        createdAt: customer.createdAt,
        displayName: customer.displayName,
        firstName: customer.firstName,
        id: customer.id,
        lastName: customer.lastName,
        orders: customerOrders,
        status: customer.status,
        updatedAt: customer.updatedAt,
        ...newness,
      };
    }

    const [identities, addresses, preferences, restrictions] = await Promise.all([
      this.database
        .select({
          active: customerIdentities.active,
          createdAt: customerIdentities.createdAt,
          id: customerIdentities.id,
          primary: customerIdentities.primary,
          source: customerIdentities.source,
          type: customerIdentities.type,
          value: customerIdentities.valueDisplay,
          verified: customerIdentities.verified,
        })
        .from(customerIdentities)
        .where(eq(customerIdentities.customerId, customerId))
        .orderBy(desc(customerIdentities.primary), asc(customerIdentities.type)),
      this.database
        .select({
          accessNotes: customerAddresses.accessNotes,
          deliveryWindow: customerAddresses.deliveryWindow,
          active: customerAddresses.active,
          city: customerAddresses.city,
          createdAt: customerAddresses.createdAt,
          geocodingStatus: customerAddresses.geocodingStatus,
          geographicZoneId: customerAddresses.geographicZoneId,
          id: customerAddresses.id,
          label: customerAddresses.label,
          latitude: customerAddresses.latitude,
          locationUrl: customerAddresses.locationUrl,
          longitude: customerAddresses.longitude,
          operationalZone: customerAddresses.operationalZone,
          primary: customerAddresses.primary,
          propertyType: customerAddresses.propertyType,
          sector: customerAddresses.sector,
          source: customerAddresses.source,
          unit: customerAddresses.unit,
          writtenAddress: customerAddresses.writtenAddress,
        })
        .from(customerAddresses)
        .where(eq(customerAddresses.customerId, customerId))
        .orderBy(desc(customerAddresses.primary), desc(customerAddresses.createdAt)),
      this.database
        .select({
          active: customerPreferences.active,
          category: customerPreferences.category,
          createdAt: customerPreferences.createdAt,
          id: customerPreferences.id,
          source: customerPreferences.source,
          value: customerPreferences.value,
        })
        .from(customerPreferences)
        .where(eq(customerPreferences.customerId, customerId))
        .orderBy(asc(customerPreferences.category), desc(customerPreferences.createdAt)),
      this.database
        .select({
          active: customerRestrictions.active,
          createdAt: customerRestrictions.createdAt,
          id: customerRestrictions.id,
          reason: customerRestrictions.reason,
          resolvedAt: customerRestrictions.resolvedAt,
          type: customerRestrictions.type,
        })
        .from(customerRestrictions)
        .where(eq(customerRestrictions.customerId, customerId))
        .orderBy(desc(customerRestrictions.active), desc(customerRestrictions.createdAt)),
    ]);

    return {
      ...customer,
      ...newness,
      addresses: addresses.map((address) => ({
        ...address,
        latitude: address.latitude === null ? null : Number(address.latitude),
        longitude: address.longitude === null ? null : Number(address.longitude),
      })),
      email:
        identities.find((identity) => identity.type === 'email' && identity.active)?.value ?? null,
      identities,
      orders: customerOrders,
      phone:
        identities.find((identity) => identity.type === 'phone' && identity.active)?.value ?? null,
      preferences,
      restrictions,
      whatsapp:
        identities.find((identity) => identity.type === 'whatsapp' && identity.active)?.value ??
        null,
    };
  }

  /** Lo que le pasó a la ficha de un cliente, sacado de la auditoría: qué, cuándo y quién. */
  public async customerHistory(customerId: string) {
    const items = await this.database
      .select({
        action: auditEvents.action,
        actorDisplayName: users.displayName,
        occurredAt: auditEvents.occurredAt,
      })
      .from(auditEvents)
      .leftJoin(users, eq(users.id, auditEvents.actorUserId))
      .where(and(eq(auditEvents.entityType, 'customer'), eq(auditEvents.entityId, customerId)))
      .orderBy(desc(auditEvents.occurredAt))
      .limit(50);
    return { items };
  }

  public async createCustomer(input: CustomerInput, context: OperationsContext) {
    return this.database
      .transaction((transaction) => this.createCustomerInTransaction(transaction, input, context))
      .catch(translateDatabaseConflict);
  }

  /**
   * La cola de avisos de un período: a quién hay que escribirle y si ya se le escribió.
   *
   * Se deriva de los pedidos y no se carga en ninguna parte. Eso es intencional: una cola que se
   * crea por adelantado hay que mantenerla —un pedido cancelado después, un cliente que cambia de
   * número, un período que se reabre— y la que se deriva está siempre al día por construcción. Lo
   * único que se guarda es lo que efectivamente se hizo (`manual_notices`), así que una fila sin
   * registro es un pendiente y no hace falta limpiar nada entre semanas.
   *
   * El texto se resuelve acá y no en la pantalla porque los valores son todos del servidor: el
   * total en pesos, la fecha de entrega, la zona, la ciudad. Resolverlo en el navegador obligaba a
   * mandar los pedidos enteros para armar una oración.
   */
  public async listManualNotices(input: {
    cycleId?: string | undefined;
    operatingSiteId?: string | null | undefined;
    templateKey: string;
    zone?: string | undefined;
  }) {
    const [template] = await this.database
      .select()
      .from(messageTemplates)
      .where(eq(messageTemplates.key, input.templateKey))
      .limit(1);
    if (!template) throw new OperationsNotFoundError('No se encontró la plantilla de mensaje');

    /*
     * Sólo lo confirmado, y la lista entera.
     *
     * Un borrador todavía no es un pedido —puede no existir mañana— y avisarle a alguien de un
     * pedido que después no se toma es peor que no avisarle nada.
     *
     * Se pagina como la exportación en vez de pedir un número grande de una: una cola truncada es
     * justo el bug que esta pantalla existe para evitar, porque los que quedan afuera no se ven
     * como pendientes, se ven como si no existieran.
     */
    const pedidos: Awaited<ReturnType<PostgresOperationsService['getOrder']>>[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.listOrders({
        ...(input.cycleId ? { cycleId: input.cycleId } : {}),
        ...(cursor ? { cursor } : {}),
        limit: 100,
        operatingSiteId: input.operatingSiteId ?? null,
        statuses: ['CONFIRMED', 'READY', 'DELIVERED'],
        ...(input.zone ? { zone: input.zone } : {}),
      });
      pedidos.push(...page.items);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);

    const registros =
      pedidos.length === 0
        ? []
        : await this.database
            .select({
              createdAt: manualNotices.createdAt,
              displayName: users.displayName,
              note: manualNotices.note,
              orderId: manualNotices.orderId,
              status: manualNotices.status,
            })
            .from(manualNotices)
            .leftJoin(users, eq(users.id, manualNotices.actorUserId))
            .where(
              and(
                eq(manualNotices.templateKey, input.templateKey),
                inArray(
                  manualNotices.orderId,
                  pedidos.map((order) => order.id),
                ),
              ),
            )
            .orderBy(desc(manualNotices.createdAt));

    return {
      items: pedidos.map((order) => {
        const registro = registros.find((row) => row.orderId === order.id);
        return {
          body: renderTemplate(template.body, templateValuesFor(order)),
          customerDisplayName: order.customer.displayName,
          customerId: order.customer.id,
          deliveryZone: order.deliveryZone ?? null,
          note: registro?.note ?? null,
          orderId: order.id,
          orderPublicNumber: order.publicNumber,
          phone: order.customer.whatsapp ?? order.customer.phone ?? null,
          sentAt: registro?.createdAt?.toISOString() ?? null,
          sentByDisplayName: registro?.displayName ?? null,
          status: registro?.status === 'skipped' ? 'skipped' : registro ? 'sent' : 'pending',
        };
      }),
      templateDisplayName: template.displayName,
      templateKey: template.key,
    };
  }

  /**
   * Anota que un aviso se mandó (o que se decidió saltearlo).
   *
   * Guarda el cuerpo tal como se mandó y no una referencia a la plantilla: la plantilla se edita, y
   * el mensaje que alguien recibió en marzo tiene que seguir siendo el que recibió. Volver a marcar
   * el mismo par pedido/plantilla reemplaza el registro anterior en lugar de acumular filas: lo que
   * importa es el último estado, y dos filas obligarían a la pantalla a decidir cuál vale.
   */
  public async markManualNotice(
    input: {
      body: string;
      note?: string | null | undefined;
      orderId: string;
      status: 'sent' | 'skipped';
      templateKey: string;
    },
    context: OperationsContext,
  ) {
    const [order] = await this.database
      .select({
        customerId: orders.customerId,
        operatingSiteId: orders.operatingSiteId,
      })
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .limit(1);
    if (!order) throw new OperationsNotFoundError('No se encontró el pedido');

    const phone = await this.database
      .select({ value: customerIdentities.valueDisplay })
      .from(customerIdentities)
      .where(
        and(
          eq(customerIdentities.customerId, order.customerId),
          eq(customerIdentities.type, 'whatsapp'),
          eq(customerIdentities.active, true),
        ),
      )
      .limit(1)
      .then(([row]) => row?.value ?? null);

    return this.database.transaction(async (transaction) => {
      await transaction
        .delete(manualNotices)
        .where(
          and(
            eq(manualNotices.orderId, input.orderId),
            eq(manualNotices.templateKey, input.templateKey),
          ),
        );
      const [registro] = await transaction
        .insert(manualNotices)
        .values({
          actorUserId: context.actorUserId,
          body: input.body,
          customerId: order.customerId,
          note: input.note ?? null,
          operatingSiteId: order.operatingSiteId,
          orderId: input.orderId,
          phone,
          status: input.status,
          templateKey: input.templateKey,
        })
        .returning();
      if (!registro) throw new Error('Manual notice insert did not return a row');

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'manual_notice.recorded',
        actor: auditActor(context),
        after: { orderId: input.orderId, status: input.status, templateKey: input.templateKey },
        correlationId: context.correlationId,
        entityId: registro.id,
        entityType: 'manual_notice',
        requestId: context.requestId,
        source: context.source,
      });
      return registro;
    });
  }

  /**
   * Qué entendimos de los pedidos importados —de una planilla o de un email—, antes de escribir
   * nada.
   *
   * Importar a ciegas crea clientes duplicados: la misma persona escrita "Ana Vega" en un email y
   * "Ana Isabel Vega" en la base son dos registros, y el día que hay que llamarla nadie sabe cuál
   * mirar. Así que esto no importa nada: resuelve, pedido por pedido, con qué cliente de la base
   * coincide y con qué variedad del menú, y devuelve eso para que una persona lo confirme.
   *
   * El matcheo de cliente va de lo más fuerte a lo más débil: el celular, el email, el nombre
   * exacto, y si no, los nombres parecidos como candidatos para que alguien elija. Un nombre
   * parecido nunca se da por bueno solo.
   *
   * El celular se compara por su clave argentina (los diez dígitos significativos) y no por
   * igualdad: el mismo número llega como `+54 9 11…`, `011…` o `11…`, y comparar el texto crea un
   * cliente por cada forma.
   */
  public async previewOrderImport(
    rows: readonly {
      customerName: string;
      email: string | null;
      /** De un mail del formulario: sus menús tienen otros nombres (`matchEmailOffering`). */
      kind?: 'email' | 'spreadsheet_import';
      items: readonly {
        quantityUnits: number;
        size: string | null;
        /** La variedad de cada plato de un Intuitivo armado por variedades, en orden. */
        slotVarieties?: readonly string[] | undefined;
        variety: string | null;
      }[];
      phone: string | null;
      rowNumber: number;
    }[],
    operatingSiteId?: string | null,
  ) {
    const menu = await this.menuForOrders(operatingSiteId ?? null);
    const periodNotice = await this.periodNotice(operatingSiteId ?? null);
    const ofertas = (menu?.offerings ?? []) as readonly {
      composable?: boolean;
      dishes?: readonly string[];
      familyName: string;
      id: string;
      sizeName: string;
    }[];
    const fijas = ofertas.filter((oferta) => !oferta.composable);
    const etiquetaDe = (offeringId: string) => {
      const oferta = ofertas.find((candidata) => candidata.id === offeringId);
      return oferta ? `${oferta.familyName} ${oferta.sizeName}`.trim() : 'Variedad';
    };

    // Sólo clientes activos: un cliente archivado ya no recibe pedidos nuevos.
    const claves = new Set(
      rows
        .map((row) => (row.phone ? argentinePhoneKey(row.phone) : null))
        .filter((clave): clave is string => clave !== null),
    );
    const identidadesDeTelefono =
      claves.size === 0
        ? []
        : (
            await this.database
              .select({
                customerId: customerIdentities.customerId,
                displayName: customers.displayName,
                value: customerIdentities.valueNormalized,
              })
              .from(customerIdentities)
              .innerJoin(customers, eq(customers.id, customerIdentities.customerId))
              .where(
                and(
                  inArray(customerIdentities.type, ['whatsapp', 'phone']),
                  eq(customerIdentities.active, true),
                  eq(customers.status, 'active'),
                ),
              )
          )
            .map((identidad) => ({ ...identidad, clave: argentinePhoneKey(identidad.value) }))
            .filter((identidad) => identidad.clave !== null && claves.has(identidad.clave));

    const correos = [
      ...new Set(
        rows
          .map((row) => row.email?.trim().toLocaleLowerCase('es-AR') ?? null)
          .filter((correo): correo is string => correo !== null && correo.length > 0),
      ),
    ];
    const identidadesDeCorreo =
      correos.length === 0
        ? []
        : await this.database
            .select({
              customerId: customerIdentities.customerId,
              displayName: customers.displayName,
              value: customerIdentities.valueNormalized,
            })
            .from(customerIdentities)
            .innerJoin(customers, eq(customers.id, customerIdentities.customerId))
            .where(
              and(
                eq(customerIdentities.type, 'email'),
                inArray(customerIdentities.valueNormalized, correos),
                eq(customerIdentities.active, true),
                eq(customers.status, 'active'),
              ),
            );

    /*
     * Los nombres se comparan sin tildes y en minúscula.
     *
     * "Agustín" y "Agustin" son la misma persona, y una planilla exportada de otro sistema pierde
     * las tildes todo el tiempo. Compararlos como vienen haría que el import cree un duplicado por
     * cada acento.
     */
    const todos = await this.database
      .select({ displayName: customers.displayName, id: customers.id })
      .from(customers)
      .where(eq(customers.status, 'active'));
    const normalizar = (value: string) =>
      value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('es-AR')
        .trim();

    /*
     * Los clientes de la ciudad del pedido (2026-12-10).
     *
     * Antes se buscaba en todas: un pedido nuevo de Neuquén firmado "Evelyn" quedó atado a la
     * Evelyn de Mendoza, con su celular, y nadie lo eligió. Lo que coincide en otra ciudad no se
     * elige solo: queda como candidato, con la ciudad al lado, para que una persona decida.
     */
    const delSitio = operatingSiteId
      ? new Set(
          (
            await this.database
              .select({ id: customerOperatingSites.customerId })
              .from(customerOperatingSites)
              .where(
                and(
                  eq(customerOperatingSites.operatingSiteId, operatingSiteId),
                  eq(customerOperatingSites.status, 'active'),
                ),
              )
          ).map((membership) => membership.id),
        )
      : null;
    const enLaCiudad = (customerId: string) => delSitio === null || delSitio.has(customerId);
    const ciudadesDe = new Map<string, string[]>();
    if (delSitio !== null) {
      for (const membership of await this.database
        .select({
          customerId: customerOperatingSites.customerId,
          name: operatingSites.displayName,
        })
        .from(customerOperatingSites)
        .innerJoin(operatingSites, eq(operatingSites.id, customerOperatingSites.operatingSiteId))
        .where(eq(customerOperatingSites.status, 'active'))) {
        ciudadesDe.set(membership.customerId, [
          ...(ciudadesDe.get(membership.customerId) ?? []),
          membership.name ?? '',
        ]);
      }
    }
    const conCiudad = (candidato: { customerId: string; displayName: string }) =>
      enLaCiudad(candidato.customerId)
        ? candidato
        : {
            ...candidato,
            displayName: `${candidato.displayName} (${(ciudadesDe.get(candidato.customerId) ?? ['otra ciudad']).join(', ')})`,
          };

    const coincidencias = rows.map((row) => {
      const clave = row.phone ? argentinePhoneKey(row.phone) : null;
      const porNumero = clave
        ? identidadesDeTelefono.find((identidad) => identidad.clave === clave)
        : undefined;
      const correo = row.email?.trim().toLocaleLowerCase('es-AR') ?? null;
      const porCorreo = correo
        ? identidadesDeCorreo.find((identidad) => identidad.value === correo)
        : undefined;

      const nombreNormalizado = normalizar(row.customerName);
      const exactos = todos.filter(
        (candidato) => normalizar(candidato.displayName) === nombreNormalizado,
      );
      /*
       * El nombre solo elige al cliente cuando no deja dudas: uno solo con ese nombre en la ciudad,
       * nombre y apellido, y sin un celular o correo en el pedido que diga otra cosa. "Evelyn" a
       * secas, o un nombre repetido, queda como candidato.
       */
      const exactosEnLaCiudad = exactos.filter((candidato) => enLaCiudad(candidato.id));
      const exacto =
        exactosEnLaCiudad.length === 1 &&
        nombreNormalizado.split(/\s+/).filter(Boolean).length >= 2 &&
        !row.phone &&
        !row.email
          ? exactosEnLaCiudad[0]
          : undefined;
      /*
       * Parecidos: las palabras de uno están todas en el otro, y el más corto tiene al menos dos.
       *
       * Por palabras y no por texto seguido. Antes era "un nombre contiene al otro", y "ana isabel
       * vega" no contiene "ana vega" porque hay un nombre en el medio: justo el caso que esto
       * existe para resolver —la misma persona con y sin su segundo nombre— no se resolvía. Y por
       * texto seguido "ana" estaba dentro de "mariana".
       *
       * El mínimo de dos palabras evita que "Ana" a secas ofrezca como candidata a cada Ana de la
       * base. No hace falta una distancia de edición que nadie puede auditar.
       */
      const palabrasDe = (nombre: string) => nombre.split(/\s+/).filter(Boolean);
      const estaContenido = (chico: string[], grande: string[]) =>
        chico.length >= 2 && chico.every((palabra) => grande.includes(palabra));
      const palabrasDelPedido = palabrasDe(nombreNormalizado);
      const parecidos = todos
        .filter((candidato) => {
          const otro = normalizar(candidato.displayName);
          if (otro === nombreNormalizado) return candidato.id !== exacto?.id;
          const palabrasOtro = palabrasDe(otro);
          return (
            estaContenido(palabrasDelPedido, palabrasOtro) ||
            estaContenido(palabrasOtro, palabrasDelPedido)
          );
        })
        .slice(0, 5);

      // Lo que coincide por celular o correo en otra ciudad también es candidato, no elegido.
      const porNumeroEnOtra =
        porNumero && !enLaCiudad(porNumero.customerId) ? porNumero : undefined;
      const porCorreoEnOtra =
        porCorreo && !enLaCiudad(porCorreo.customerId) ? porCorreo : undefined;
      const candidatosDeAfuera = [porNumeroEnOtra, porCorreoEnOtra]
        .filter((item): item is NonNullable<typeof item> => item !== undefined)
        .map((item) => ({ customerId: item.customerId, displayName: item.displayName }));
      const customerMatch =
        porNumero && !porNumeroEnOtra
          ? {
              /*
               * Si el correo apunta a OTRO cliente, queda como candidato: dos señales fuertes que
               * discrepan son justo el caso en que una persona tiene que mirar, y callarlo sería
               * elegir una de las dos sin decirlo.
               */
              candidates:
                porCorreo && porCorreo.customerId !== porNumero.customerId
                  ? [{ customerId: porCorreo.customerId, displayName: porCorreo.displayName }]
                  : [],
              customerId: porNumero.customerId,
              displayName: porNumero.displayName,
              kind: 'telefono' as const,
            }
          : porCorreo && !porCorreoEnOtra
            ? {
                candidates: [],
                customerId: porCorreo.customerId,
                displayName: porCorreo.displayName,
                kind: 'email' as const,
              }
            : exacto
              ? {
                  candidates: [],
                  customerId: exacto.id,
                  displayName: exacto.displayName,
                  kind: 'nombre' as const,
                }
              : (() => {
                  const candidates = [
                    ...candidatosDeAfuera,
                    ...parecidos.map((candidato) => ({
                      customerId: candidato.id,
                      displayName: candidato.displayName,
                    })),
                  ]
                    .filter(
                      (candidato, index, todosLosCandidatos) =>
                        todosLosCandidatos.findIndex(
                          (otro) => otro.customerId === candidato.customerId,
                        ) === index,
                    )
                    .slice(0, 5)
                    .map(conCiudad);
                  return {
                    candidates,
                    customerId: null,
                    displayName: null,
                    kind: candidates.length > 0 ? ('parecidos' as const) : ('nuevo' as const),
                  };
                })();

      const itemMatches = row.items.map((item) =>
        (row.kind === 'email' ? matchEmailOffering : matchOffering)(
          item.variety,
          item.size,
          ofertas,
        ),
      );

      /*
       * Un Intuitivo armado por variedades ("keto, keto, vegetariano, keto, keto"): cada plato es
       * el de esa variedad, en esa posición, del menú publicado. Si alguno no se encuentra se avisa
       * y los platos quedan para elegir a mano en el pedido.
       */
      const notices: string[] = [];
      if (row.kind === 'email') {
        for (const [index, item] of row.items.entries()) {
          if (!emailMenuFamily(item.variety)) continue;
          const id = itemMatches[index];
          notices.push(
            id
              ? `El correo dice «${item.variety ?? ''}»: se toma como ${etiquetaDe(id)}.`
              : `No encontramos a qué corresponde «${item.variety ?? ''} ${item.size ?? ''}» en el menú de esta ciudad: elegí la variedad.`,
          );
        }
      }
      const itemDishes = row.items.map((item) => {
        if (!item.slotVarieties) return null;
        const platos = item.slotVarieties.map((variedad, posicion) => {
          if (!variedad) return null;
          const id = matchOffering(variedad, item.size, fijas);
          return fijas.find((oferta) => oferta.id === id)?.dishes?.[posicion] ?? null;
        });
        const faltan = item.slotVarieties.filter(
          (variedad, posicion) => variedad && !platos[posicion],
        );
        if (faltan.length > 0) {
          notices.push(
            `No encontramos en el menú el plato de ${[...new Set(faltan)].join(', ')} ${item.size ?? ''}: elegí los platos del Intuitivo en el pedido.`.replace(
              /\s+:/,
              ':',
            ),
          );
          return null;
        }
        return platos.filter((plato): plato is string => plato !== null);
      });

      return { customerMatch, itemDishes, itemMatches, notices, rowNumber: row.rowNumber };
    });

    /*
     * ¿Este cliente ya tiene un pedido igual en este período?
     *
     * Pegar dos veces los mismos emails es lo más probable que va a pasar, y sin esto cada pegado
     * duplica los pedidos. Sólo se compara cuando el cliente ya existe y todas las variedades se
     * reconocieron: con una variedad sin emparejar no hay forma de saber si es el mismo pedido.
     * Se avisa y no se bloquea, porque dos pedidos iguales son legítimos si pidió dos veces.
     */
    const clientesConocidos = [
      ...new Set(
        coincidencias
          .map((coincidencia) => coincidencia.customerMatch.customerId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const firmaDe = (items: readonly { offeringId: string; quantityUnits: number }[]) => {
      const porOferta = new Map<string, number>();
      for (const item of items) {
        porOferta.set(item.offeringId, (porOferta.get(item.offeringId) ?? 0) + item.quantityUnits);
      }
      return [...porOferta.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([oferta, cantidad]) => `${oferta}×${String(cantidad)}`)
        .join('|');
    };
    const pedidosPorCliente = new Map<
      string,
      { firma: string; publicNumber: string; summary: string }[]
    >();
    if (menu && clientesConocidos.length > 0) {
      const lineas = await this.database
        .select({
          customerId: orders.customerId,
          offeringId: orderItems.offeringId,
          orderId: orders.id,
          publicNumber: orders.publicNumber,
          quantityUnits: orderItems.quantityUnits,
        })
        .from(orders)
        .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
        .where(
          and(
            eq(orders.weeklyMenuId, menu.id),
            inArray(orders.customerId, clientesConocidos),
            ne(orders.status, 'CANCELLED'),
          ),
        );
      const porPedido = new Map<
        string,
        {
          customerId: string;
          items: { offeringId: string; quantityUnits: number }[];
          publicNumber: string;
        }
      >();
      for (const linea of lineas) {
        if (!linea.offeringId) continue;
        const actual = porPedido.get(linea.orderId) ?? {
          customerId: linea.customerId,
          items: [],
          publicNumber: linea.publicNumber,
        };
        actual.items.push({ offeringId: linea.offeringId, quantityUnits: linea.quantityUnits });
        porPedido.set(linea.orderId, actual);
      }
      for (const pedido of porPedido.values()) {
        const lista = pedidosPorCliente.get(pedido.customerId) ?? [];
        lista.push({
          firma: firmaDe(pedido.items),
          publicNumber: pedido.publicNumber,
          summary: pedido.items
            .map((item) => `${etiquetaDe(item.offeringId)} × ${String(item.quantityUnits)}`)
            .join(' + '),
        });
        pedidosPorCliente.set(pedido.customerId, lista);
      }
    }

    /*
     * Repetidos dentro de la misma planilla: el mismo cliente (por id, celular o nombre) con el
     * mismo pedido en dos filas. El segundo arranca destildado, igual que uno que ya está en el
     * período. Si el pedido es distinto, sólo se avisa: puede ser un segundo pedido de verdad.
     */
    const vistos = new Map<string, { firma: string | null; rowNumber: number }[]>();
    const enLaPlanilla = new Map<number, { igual: number | null; otro: number | null }>();
    for (const coincidencia of coincidencias) {
      const row = rows.find((candidata) => candidata.rowNumber === coincidencia.rowNumber);
      if (!row) continue;
      const clave =
        coincidencia.customerMatch.customerId ??
        (row.phone ? argentinePhoneKey(row.phone) : null) ??
        normalizar(row.customerName);
      const firma = coincidencia.itemMatches.every((id) => id !== null)
        ? firmaDe(
            row.items.map((item, index) => ({
              offeringId: coincidencia.itemMatches[index] as string,
              quantityUnits: item.quantityUnits,
            })),
          )
        : null;
      const anteriores = vistos.get(clave) ?? [];
      const igual = anteriores.find((anterior) => firma !== null && anterior.firma === firma);
      enLaPlanilla.set(row.rowNumber, {
        igual: igual?.rowNumber ?? null,
        otro: igual ? null : (anteriores[0]?.rowNumber ?? null),
      });
      vistos.set(clave, [...anteriores, { firma, rowNumber: row.rowNumber }]);
    }

    return {
      matches: coincidencias.map((coincidencia) => {
        const todasReconocidas = coincidencia.itemMatches.every((id) => id !== null);
        const cliente = coincidencia.customerMatch.customerId;
        const row = rows.find((candidata) => candidata.rowNumber === coincidencia.rowNumber);
        const firma =
          todasReconocidas && row
            ? firmaDe(
                row.items.map((item, index) => ({
                  offeringId: coincidencia.itemMatches[index] as string,
                  quantityUnits: item.quantityUnits,
                })),
              )
            : null;
        const igual =
          cliente && firma
            ? (pedidosPorCliente.get(cliente) ?? []).find((pedido) => pedido.firma === firma)
            : undefined;
        const repetido = enLaPlanilla.get(coincidencia.rowNumber);
        return {
          customerMatch: coincidencia.customerMatch,
          duplicateOf:
            igual?.publicNumber ??
            (repetido?.igual ? `la fila ${String(repetido.igual)} de esta planilla` : null),
          // Todo lo que el cliente ya tiene en el período, igual o no: para ver qué ya está cargado.
          existingOrders: cliente
            ? (pedidosPorCliente.get(cliente) ?? []).map(({ publicNumber, summary }) => ({
                publicNumber,
                summary,
              }))
            : [],
          itemDishes: coincidencia.itemDishes,
          itemMatches: coincidencia.itemMatches,
          notices: [
            ...coincidencia.notices,
            ...(repetido?.otro
              ? [
                  `Este cliente también aparece en la fila ${String(repetido.otro)} con otro pedido: revisá que no sea el mismo.`,
                ]
              : []),
          ],
          rowNumber: coincidencia.rowNumber,
        };
      }),
      menuId: menu?.id ?? null,
      periodNotice,
      /*
       * Lo que se puede elegir a mano cuando una variedad no se reconoce.
       *
       * Sin los Intuitivos: necesitan que alguien elija los platos, y un pedido por email o por
       * planilla no los trae.
       */
      offerings: ofertas
        .filter((oferta) => !oferta.composable)
        .map((oferta) => ({
          id: oferta.id,
          label: `${oferta.familyName} ${oferta.sizeName}`.trim(),
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'es-AR')),
    };
  }

  /**
   * Imports are deliberately one database transaction: either every contact is
   * persisted (with its audit trail) or the operator can correct the sheet and retry.
   */
  /**
   * Concilia una planilla de clientes contra los que ya están, fila por fila, antes de importar.
   *
   * Un teléfono se reconoce por su clave de diez dígitos (`argentinePhoneKey`): "1156380959" y
   * "+54 9 11 5638-0959" son la misma línea. Se compara contra todas las identidades activas,
   * también las de clientes archivados: siguen ocupando el número, y antes eso hacía fallar la
   * importación entera con un "ya existe" sin decir quién.
   *
   * Una fila sin teléfono ni correo se reconoce por nombre y dirección (sin mayúsculas, tildes ni
   * espacios de más): la misma persona cargada varias veces en la planilla, o que ya está cargada.
   * Si tampoco tiene dirección, alcanza con el nombre.
   */
  public async reconcileCustomerImport(inputs: readonly CustomerInput[]) {
    const phonesOf = (input: CustomerInput) =>
      [
        ...(input.phone ? [{ type: 'phone' as const, value: input.phone }] : []),
        ...(input.identities ?? [])
          .filter((identity) => identity.type === 'whatsapp' || identity.type === 'phone')
          .map((identity) => ({
            type: identity.type as 'phone' | 'whatsapp',
            value: identity.value,
          })),
      ]
        .map((phone) => ({
          ...phone,
          key: argentinePhoneKey(phone.value) ?? phone.value.replace(/\D/g, ''),
        }))
        .filter((phone) => phone.key.length >= 6);
    const emailOf = (input: CustomerInput) => {
      const email =
        input.email ?? input.identities?.find((identity) => identity.type === 'email')?.value;
      return email ? email.trim().toLocaleLowerCase('es-AR') : null;
    };

    const plain = (value: string | null | undefined) =>
      (value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('es-AR')
        .replace(/[^a-z0-9ñ]+/g, ' ')
        .trim();
    const addressOf = (input: CustomerInput) =>
      plain(
        input.addresses?.find((address) => address.primary)?.writtenAddress ??
          input.addresses?.[0]?.writtenAddress,
      );

    const keys = new Set(inputs.flatMap((input) => phonesOf(input).map((phone) => phone.key)));
    const emails = [...new Set(inputs.map(emailOf).filter((email): email is string => !!email))];

    const existingPhones = new Map<
      string,
      { customerId: string; displayName: string; matchedBy: 'phone' | 'whatsapp'; status: string }
    >();
    if (keys.size > 0) {
      const rows = await this.database
        .select({
          customerId: customerIdentities.customerId,
          displayName: customers.displayName,
          status: customers.status,
          type: customerIdentities.type,
          value: customerIdentities.valueNormalized,
        })
        .from(customerIdentities)
        .innerJoin(customers, eq(customers.id, customerIdentities.customerId))
        .where(
          and(
            inArray(customerIdentities.type, ['whatsapp', 'phone']),
            eq(customerIdentities.active, true),
          ),
        );
      for (const row of rows) {
        const key = argentinePhoneKey(row.value) ?? row.value.replace(/\D/g, '');
        if (keys.has(key) && !existingPhones.has(key)) {
          existingPhones.set(key, {
            customerId: row.customerId,
            displayName: row.displayName,
            matchedBy: row.type === 'whatsapp' ? 'whatsapp' : 'phone',
            status: row.status,
          });
        }
      }
    }
    const existingEmails = new Map<
      string,
      { customerId: string; displayName: string; status: string }
    >();
    if (emails.length > 0) {
      const rows = await this.database
        .select({
          customerId: customerIdentities.customerId,
          displayName: customers.displayName,
          status: customers.status,
          value: customerIdentities.valueNormalized,
        })
        .from(customerIdentities)
        .innerJoin(customers, eq(customers.id, customerIdentities.customerId))
        .where(
          and(
            eq(customerIdentities.type, 'email'),
            inArray(customerIdentities.valueNormalized, emails),
            eq(customerIdentities.active, true),
          ),
        );
      for (const row of rows) existingEmails.set(row.value, row);
    }

    // Sólo hace falta para las filas que no traen teléfono ni correo.
    const byName = new Map<
      string,
      { address: string; customerId: string; displayName: string; status: string }[]
    >();
    if (inputs.some((input) => phonesOf(input).length === 0 && !emailOf(input))) {
      const rows = await this.database
        .select({
          address: customerAddresses.writtenAddress,
          customerId: customers.id,
          displayName: customers.displayName,
          status: customers.status,
        })
        .from(customers)
        .leftJoin(customerAddresses, eq(customerAddresses.customerId, customers.id));
      for (const row of rows) {
        const name = plain(row.displayName);
        if (!name) continue;
        const list = byName.get(name) ?? [];
        list.push({ ...row, address: plain(row.address) });
        byName.set(name, list);
      }
    }

    const seen = new Map<string, number>();
    return inputs.map((input, index) => {
      const phones = phonesOf(input);
      const email = emailOf(input);
      const name = plain(input.displayName);
      const address = addressOf(input);
      const reachable = phones.length > 0 || !!email;
      const phoneMatch = phones.map((phone) => existingPhones.get(phone.key)).find(Boolean);
      const emailMatch = email ? existingEmails.get(email) : undefined;
      const sameName = !reachable && name ? (byName.get(name) ?? []) : [];
      const nameMatch = address
        ? sameName.find((candidate) => candidate.address === address)
        : sameName[0];
      const match =
        phoneMatch ??
        (emailMatch
          ? { ...emailMatch, matchedBy: 'email' as const }
          : nameMatch
            ? {
                customerId: nameMatch.customerId,
                displayName: nameMatch.displayName,
                matchedBy: address ? ('address' as const) : ('name' as const),
                status: nameMatch.status,
              }
            : undefined);
      const ownKeys = [
        ...phones.map((phone) => `t:${phone.key}`),
        ...(email ? [`e:${email}`] : []),
        ...(!reachable && name ? [`n:${name}|${address}`] : []),
      ];
      const repeatedOf = ownKeys.map((key) => seen.get(key)).find((row) => row !== undefined);
      for (const key of ownKeys) if (!seen.has(key)) seen.set(key, index);
      return match
        ? { match, repeatedOf: null, status: 'existing' as const }
        : repeatedOf !== undefined
          ? { match: null, repeatedOf, status: 'repeated' as const }
          : { match: null, repeatedOf: null, status: 'new' as const };
    });
  }

  public async importCustomers(inputs: readonly CustomerInput[], context: OperationsContext) {
    return this.database
      .transaction(async (transaction) => {
        const created = [];
        for (const input of inputs) {
          created.push(await this.createCustomerInTransaction(transaction, input, context));
        }
        return created;
      })
      .catch(translateDatabaseConflict);
  }

  private async createCustomerInTransaction(
    transaction: DatabaseTransaction,
    input: CustomerInput,
    context: OperationsContext,
  ) {
    const [created] = await transaction
      .insert(customers)
      .values({
        displayName: normalizeCustomerText(input.displayName),
        firstName: input.firstName ? normalizeCustomerText(input.firstName) : undefined,
        internalNotes: input.internalNotes,
        isNewOverride: input.isNewOverride ?? null,
        lastName: input.lastName ? normalizeCustomerText(input.lastName) : undefined,
      })
      .returning({
        createdAt: customers.createdAt,
        displayName: customers.displayName,
        id: customers.id,
        status: customers.status,
      });
    if (!created) throw new Error('Customer creation did not return a row');

    // A customer becomes visible in an operation through an explicit membership, created in the
    // same transaction as the customer itself.
    /*
     * La operación es la elegida arriba; si se está en "Todas las ciudades", la de la zona del
     * domicilio, que la dice sin lugar a dudas. Antes una planilla importada desde la vista global
     * se rechazaba entera con un error que no dejaba seguir, aunque la zona ya estaba elegida.
     */
    let operatingSiteId = input.operatingSiteId ?? null;
    const zoneId = input.addresses?.[0]?.geographicZoneId;
    if (!operatingSiteId && zoneId) {
      const [zone] = await transaction
        .select({ operatingSiteId: geographicZones.operatingSiteId })
        .from(geographicZones)
        .where(eq(geographicZones.id, zoneId))
        .limit(1);
      operatingSiteId = zone?.operatingSiteId ?? null;
    }
    if (!operatingSiteId)
      throw new OperationsConflictError(
        'Un cliente necesita una ciudad: elegila arriba, o cargale un domicilio con su zona',
      );
    await transaction
      .insert(customerOperatingSites)
      .values({ customerId: created.id, operatingSiteId })
      .onConflictDoNothing();

    const suppliedIdentities: CustomerIdentityInput[] = [
      input.email
        ? {
            primary: true,
            source: 'manual',
            type: 'email',
            value: input.email,
            verified: false,
          }
        : null,
      input.phone
        ? {
            primary: true,
            source: 'manual',
            type: 'phone',
            value: input.phone,
            verified: false,
          }
        : null,
      ...(input.identities ?? []),
    ].filter((value) => value !== null);

    const identityValues = [
      ...new Map(
        suppliedIdentities.map((identity) => {
          const type = identity.type.trim().toLowerCase();
          const normalized = normalizeCustomerIdentity(type, identity.value);
          return [
            `${type}\u0000${normalized}`,
            {
              active: true,
              customerId: created.id,
              primary: identity.primary,
              source: identity.source,
              type,
              valueDisplay: normalizeCustomerText(identity.value),
              valueNormalized: normalized,
              verified: identity.verified,
            },
          ] as const;
        }),
      ).values(),
    ];
    const primaryTypes = identityValues.filter(({ primary }) => primary).map(({ type }) => type);
    if (new Set(primaryTypes).size !== primaryTypes.length) {
      throw new OperationsConflictError('Sólo puede haber un contacto principal de cada tipo');
    }

    if (identityValues.length > 0)
      await transaction.insert(customerIdentities).values(identityValues);

    const addressValues = [];
    for (const address of input.addresses ?? []) {
      assertCoordinatePair(address.latitude, address.longitude);
      addressValues.push({
        ...address,
        customerId: created.id,
        latitude: address.latitude?.toString(),
        longitude: address.longitude?.toString(),
        neighborhoodId: await this.resolveNeighborhood(
          transaction,
          address.geographicZoneId,
          address.sector,
        ),
      });
    }
    if (addressValues.filter(({ primary }) => primary).length > 1) {
      throw new OperationsConflictError('Sólo puede haber un domicilio principal');
    }
    if (addressValues.length > 0) await transaction.insert(customerAddresses).values(addressValues);

    if (input.restrictions && input.restrictions.length > 0) {
      await transaction.insert(customerRestrictions).values(
        input.restrictions.map((restriction) => ({
          createdByUserId: context.actorUserId,
          customerId: created.id,
          reason: restriction.reason,
          type: restriction.type,
        })),
      );
    }

    const audit = new AuditService(new PostgresAuditSink(transaction));
    await audit.record({
      action: 'customer.created',
      actor: auditActor(context),
      after: { status: created.status },
      correlationId: context.correlationId,
      entityId: created.id,
      entityType: 'customer',
      requestId: context.requestId,
      source: context.source,
    });
    await appendDomainEvent(transaction, {
      aggregateId: created.id,
      aggregateType: 'customer',
      correlationId: context.correlationId,
      name: 'CUSTOMER_CREATED',
      payload: { customerId: created.id },
    });

    return {
      ...created,
      email: input.email?.trim() ?? null,
      phone: input.phone?.trim() ?? null,
      whatsapp:
        suppliedIdentities.find((identity) => identity.type.toLowerCase() === 'whatsapp')?.value ??
        null,
    };
  }

  public async updateCustomer(
    customerId: string,
    input: CustomerUpdateInput,
    includeSensitive: boolean,
    context: OperationsContext,
  ) {
    await this.database.transaction(async (transaction) => {
      const [before] = await transaction
        .select({
          displayName: customers.displayName,
          firstName: customers.firstName,
          id: customers.id,
          lastName: customers.lastName,
          status: customers.status,
        })
        .from(customers)
        .where(eq(customers.id, customerId))
        .limit(1);
      if (!before) throw new OperationsNotFoundError('No se encontró el cliente');

      const changes = {
        ...(input.displayName !== undefined
          ? { displayName: normalizeCustomerText(input.displayName) }
          : {}),
        ...(input.firstName !== undefined
          ? { firstName: input.firstName ? normalizeCustomerText(input.firstName) : null }
          : {}),
        ...(input.internalNotes !== undefined ? { internalNotes: input.internalNotes } : {}),
        ...(input.isNewOverride !== undefined ? { isNewOverride: input.isNewOverride } : {}),
        ...(input.lastName !== undefined
          ? { lastName: input.lastName ? normalizeCustomerText(input.lastName) : null }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        updatedAt: new Date(),
      };
      await transaction.update(customers).set(changes).where(eq(customers.id, customerId));
      await this.auditCustomerMutation(transaction, customerId, 'customer.updated', context, {
        after: { changedFields: Object.keys(input), status: input.status ?? before.status },
        before: { status: before.status },
      });
    });
    return this.getCustomer(customerId, includeSensitive);
  }

  public async addCustomerIdentity(
    customerId: string,
    input: CustomerIdentityInput,
    context: OperationsContext,
  ) {
    const identity = await this.database
      .transaction(async (transaction) => {
        await this.requireCustomer(transaction, customerId);
        const type = input.type.trim().toLowerCase();
        if (input.primary) {
          await transaction
            .update(customerIdentities)
            .set({ primary: false, updatedAt: new Date() })
            .where(
              and(
                eq(customerIdentities.customerId, customerId),
                eq(customerIdentities.type, type),
                eq(customerIdentities.active, true),
              ),
            );
        }
        const [created] = await transaction
          .insert(customerIdentities)
          .values({
            customerId,
            primary: input.primary,
            source: input.source,
            type,
            valueDisplay: normalizeCustomerText(input.value),
            valueNormalized: normalizeCustomerIdentity(type, input.value),
            verified: input.verified,
          })
          .returning();
        if (!created) throw new Error('Identity creation did not return a row');
        await this.auditCustomerMutation(
          transaction,
          customerId,
          'customer.identity_added',
          context,
          {
            metadata: { identityId: created.id, type },
          },
        );
        return created;
      })
      .catch(translateDatabaseConflict);
    return { ...identity, value: identity.valueDisplay };
  }

  /** Records that look like the same person — a suggestion list, never acted on automatically. */
  public async listMergeCandidates(limit: number) {
    return findMergeCandidates(this.database, limit);
  }

  public async mergeCustomers(
    input: { mergedId: string; survivorId: string },
    context: OperationsContext,
  ) {
    return mergeCustomers(this.database, input, context);
  }

  /**
   * Sacar un cliente de encima.
   *
   * Dos resultados distintos según lo que el cliente tenga colgando, y la diferencia importa:
   *
   * - **Sin pedidos**: se borra de verdad. Es el caso que motivó esto —un duplicado, una prueba, un
   *   contacto cargado dos veces—, y archivar un registro que nunca compró nada sólo ensucia la
   *   lista para siempre. Identidades, direcciones, preferencias y restricciones se van con él por
   *   cascada; una conversación queda huérfana y no borrada (`set null`), porque el mensaje existió.
   * - **Con pedidos**: se archiva. La clave foránea de `orders` es `restrict` justamente para que
   *   esto no sea una decisión: borrar al cliente destruiría el historial de venta, la facturación y
   *   la trazabilidad de la auditoría. Queda en `archived`, fuera de las listas, y se puede
   *   reactivar editándolo.
   *
   * Devuelve cuál de los dos pasó para que la pantalla lo pueda decir, en vez de que quien tocó el
   * botón tenga que adivinar por qué el nombre sigue apareciendo.
   */
  public async deleteCustomer(
    customerId: string,
    context: OperationsContext,
  ): Promise<{ orderCount: number; outcome: 'ARCHIVED' | 'DELETED' }> {
    return this.database.transaction(async (transaction) => {
      const [existing] = await transaction
        .select({ displayName: customers.displayName, id: customers.id, status: customers.status })
        .from(customers)
        .where(eq(customers.id, customerId))
        .limit(1);
      if (!existing) throw new OperationsNotFoundError('No se encontró el cliente');

      const [counted] = await transaction
        .select({ orderCount: sql<number>`count(*)` })
        .from(orders)
        .where(eq(orders.customerId, customerId));
      const orderCount = Number(counted?.orderCount ?? 0);

      if (orderCount > 0) {
        await transaction
          .update(customers)
          .set({ status: 'archived', updatedAt: new Date() })
          .where(eq(customers.id, customerId));
        await this.auditCustomerMutation(transaction, customerId, 'customer.archived', context, {
          after: { orderCount, status: 'archived' },
          before: { status: existing.status },
        });
        return { orderCount, outcome: 'ARCHIVED' as const };
      }

      /*
       * La auditoría va ANTES del borrado: `customer.deleted` referencia al cliente por
       * `entityId`, y si la fila ya no está no queda quién dice qué se borró ni con qué nombre.
       */
      await this.auditCustomerMutation(transaction, customerId, 'customer.deleted', context, {
        after: { displayName: existing.displayName },
        before: { status: existing.status },
      });
      await transaction.delete(customers).where(eq(customers.id, customerId));
      return { orderCount: 0, outcome: 'DELETED' as const };
    });
  }

  public async updateCustomerIdentity(
    customerId: string,
    identityId: string,
    input: CustomerIdentityUpdateInput,
    context: OperationsContext,
  ) {
    return this.database
      .transaction(async (transaction) => {
        const [current] = await transaction
          .select()
          .from(customerIdentities)
          .where(
            and(
              eq(customerIdentities.id, identityId),
              eq(customerIdentities.customerId, customerId),
            ),
          )
          .limit(1);
        if (!current)
          throw new OperationsNotFoundError('No se encontró el dato de contacto del cliente');
        const nextActive = input.active ?? current.active;
        const nextPrimary = nextActive && (input.primary ?? current.primary);
        if (nextPrimary) {
          await transaction
            .update(customerIdentities)
            .set({ primary: false, updatedAt: new Date() })
            .where(
              and(
                eq(customerIdentities.customerId, customerId),
                eq(customerIdentities.type, current.type),
                eq(customerIdentities.active, true),
              ),
            );
        }
        const [updated] = await transaction
          .update(customerIdentities)
          .set({
            active: nextActive,
            primary: nextPrimary,
            ...(input.value
              ? {
                  valueDisplay: normalizeCustomerText(input.value),
                  valueNormalized: normalizeCustomerIdentity(current.type, input.value),
                }
              : {}),
            ...(input.verified !== undefined ? { verified: input.verified } : {}),
            updatedAt: new Date(),
          })
          .where(eq(customerIdentities.id, identityId))
          .returning();
        if (!updated) throw new Error('Identity update did not return a row');
        await this.auditCustomerMutation(
          transaction,
          customerId,
          'customer.identity_updated',
          context,
          {
            metadata: { identityId, type: current.type },
          },
        );
        return { ...updated, value: updated.valueDisplay };
      })
      .catch(translateDatabaseConflict);
  }

  /**
   * El barrio de un domicilio a partir de cómo está escrito, dentro de su zona.
   *
   * Si no existe, se crea: los barrios aparecen a medida que se cargan domicilios y planillas, sin
   * que alguien tenga que darlos de alta antes. "Núñez" y "nuñez" son el mismo (`neighborhoodKey`).
   */
  private async resolveNeighborhood(
    transaction: DatabaseTransaction,
    geographicZoneId: string,
    name: string | null | undefined,
  ): Promise<string | null> {
    const displayName = name ? normalizeCustomerText(name) : '';
    const nameKey = neighborhoodKey(displayName);
    if (!nameKey) return null;
    await transaction
      .insert(neighborhoods)
      .values({ displayName, geographicZoneId, nameKey })
      .onConflictDoNothing({ target: [neighborhoods.geographicZoneId, neighborhoods.nameKey] });
    const [row] = await transaction
      .select({ id: neighborhoods.id })
      .from(neighborhoods)
      .where(
        and(
          eq(neighborhoods.geographicZoneId, geographicZoneId),
          eq(neighborhoods.nameKey, nameKey),
        ),
      )
      .limit(1);
    return row?.id ?? null;
  }

  public async addCustomerAddress(
    customerId: string,
    input: CustomerAddressInput,
    context: OperationsContext,
  ) {
    assertCoordinatePair(input.latitude, input.longitude);
    return this.database
      .transaction(async (transaction) => {
        await this.requireCustomer(transaction, customerId);
        if (input.primary) await this.clearPrimaryAddress(transaction, customerId);
        const [created] = await transaction
          .insert(customerAddresses)
          .values({
            ...input,
            customerId,
            latitude: input.latitude?.toString(),
            longitude: input.longitude?.toString(),
            neighborhoodId: await this.resolveNeighborhood(
              transaction,
              input.geographicZoneId,
              input.sector,
            ),
          })
          .returning();
        if (!created) throw new Error('Address creation did not return a row');
        await this.auditCustomerMutation(
          transaction,
          customerId,
          'customer.address_added',
          context,
          {
            metadata: { addressId: created.id },
          },
        );
        return {
          ...created,
          latitude: created.latitude === null ? null : Number(created.latitude),
          longitude: created.longitude === null ? null : Number(created.longitude),
        };
      })
      .catch(translateDatabaseConflict);
  }

  public async updateCustomerAddress(
    customerId: string,
    addressId: string,
    input: CustomerAddressUpdateInput,
    context: OperationsContext,
  ) {
    return this.database
      .transaction(async (transaction) => {
        const [current] = await transaction
          .select()
          .from(customerAddresses)
          .where(
            and(eq(customerAddresses.id, addressId), eq(customerAddresses.customerId, customerId)),
          )
          .limit(1);
        if (!current) throw new OperationsNotFoundError('No se encontró el domicilio del cliente');
        const { latitude: inputLatitude, longitude: inputLongitude, ...addressChanges } = input;
        const latitude =
          inputLatitude === null
            ? undefined
            : (inputLatitude ?? (current.latitude === null ? undefined : Number(current.latitude)));
        const longitude =
          inputLongitude === null
            ? undefined
            : (inputLongitude ??
              (current.longitude === null ? undefined : Number(current.longitude)));
        assertCoordinatePair(latitude, longitude);
        const nextActive = input.active ?? current.active;
        const nextPrimary = nextActive && (input.primary ?? current.primary);
        if (nextPrimary) await this.clearPrimaryAddress(transaction, customerId);
        // El barrio sigue al texto del barrio: si cambia, se vuelve a resolver.
        const neighborhoodChanges =
          input.sector !== undefined
            ? {
                neighborhoodId: await this.resolveNeighborhood(
                  transaction,
                  current.geographicZoneId,
                  input.sector,
                ),
              }
            : {};
        const [updated] = await transaction
          .update(customerAddresses)
          .set({
            ...addressChanges,
            ...neighborhoodChanges,
            active: nextActive,
            primary: nextPrimary,
            ...(inputLatitude !== undefined
              ? { latitude: inputLatitude === null ? null : inputLatitude.toString() }
              : {}),
            ...(inputLongitude !== undefined
              ? { longitude: inputLongitude === null ? null : inputLongitude.toString() }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(customerAddresses.id, addressId))
          .returning();
        if (!updated) throw new Error('Address update did not return a row');
        await this.auditCustomerMutation(
          transaction,
          customerId,
          'customer.address_updated',
          context,
          {
            metadata: { addressId },
          },
        );
        return {
          ...updated,
          latitude: updated.latitude === null ? null : Number(updated.latitude),
          longitude: updated.longitude === null ? null : Number(updated.longitude),
        };
      })
      .catch(translateDatabaseConflict);
  }

  public async requestAddressGeocoding(
    customerId: string,
    addressId: string,
    input: { idempotencyKey: string },
    context: OperationsContext,
  ) {
    const initialized = await this.database.transaction(async (transaction) => {
      const [address] = await transaction
        .select()
        .from(customerAddresses)
        .where(
          and(
            eq(customerAddresses.id, addressId),
            eq(customerAddresses.customerId, customerId),
            eq(customerAddresses.active, true),
          ),
        )
        .limit(1);
      if (!address) throw new OperationsNotFoundError('No se encontró el domicilio del cliente');

      const [created] = await transaction
        .insert(geocodingRequests)
        .values({
          addressId,
          idempotencyKey: input.idempotencyKey,
          locationUrl: address.locationUrl,
          providerKey: this.geocodingProvider.key,
          queryText: address.writtenAddress,
          requestedByUserId: context.actorUserId,
        })
        .onConflictDoNothing({ target: geocodingRequests.idempotencyKey })
        .returning();

      if (!created) {
        const [existing] = await transaction
          .select({ addressId: geocodingRequests.addressId, id: geocodingRequests.id })
          .from(geocodingRequests)
          .where(eq(geocodingRequests.idempotencyKey, input.idempotencyKey))
          .limit(1);
        if (!existing || existing.addressId !== addressId) {
          throw new OperationsConflictError(
            'La clave de idempotencia ya fue utilizada para otra solicitud.',
          );
        }
        return { address, created: false as const, requestId: existing.id };
      }

      await transaction
        .update(customerAddresses)
        .set({ geocodingStatus: 'GEOCODING', updatedAt: new Date() })
        .where(eq(customerAddresses.id, addressId));
      await this.auditCustomerMutation(
        transaction,
        customerId,
        'customer.address_geocoding_requested',
        context,
        { metadata: { addressId, geocodingRequestId: created.id } },
      );
      await appendDomainEvent(transaction, {
        aggregateId: customerId,
        aggregateType: 'customer',
        correlationId: context.correlationId,
        name: 'CUSTOMER_ADDRESS_GEOCODING_REQUESTED',
        payload: { addressId, customerId, geocodingRequestId: created.id },
      });
      return { address, created: true as const, requestId: created.id };
    });

    if (!initialized.created) {
      return this.loadAddressGeocodingRequest(customerId, addressId, initialized.requestId);
    }

    const geocodingSettings = await this.geocodingSettingsForZone(
      initialized.address.geographicZoneId,
    );
    const locality = geocodingSettings.area?.localities
      ? localityOfAddress(geocodingSettings.area.localities, [
          initialized.address.writtenAddress,
          initialized.address.unit,
          initialized.address.city,
          geocodingSettings.zoneName,
        ])
      : null;
    let candidates: ReturnType<typeof validateGeocodingCandidates>;
    try {
      candidates = validateGeocodingCandidates(
        await this.geocodingProvider.geocode({
          idempotencyKey: input.idempotencyKey,
          normalize: geocodingSettings.useAi,
          ...(geocodingSettings.origin
            ? { origin: geocodingSettings.origin, radiusKm: geocodingSettings.radiusKm }
            : {}),
          ...(geocodingSettings.area?.localities
            ? {
                area: {
                  points: geocodingSettings.area.localities,
                  radiusKm: LOCALITY_RADIUS_KM,
                },
              }
            : {}),
          ...(locality
            ? {
                locality: {
                  latitude: locality.latitude,
                  longitude: locality.longitude,
                  name: locality.name,
                },
              }
            : {}),
          /*
           * La ciudad cargada en el domicilio antes que la referencia de la ciudad (2026-11-30): un
           * domicilio de Luján de Cuyo se buscaba con la referencia de Mendoza y salía en Godoy Cruz.
           */
          ...((locality?.name ?? initialized.address.city ?? geocodingSettings.cityContext)
            ? {
                cityHint:
                  locality?.name ??
                  initialized.address.city ??
                  geocodingSettings.cityContext ??
                  undefined,
              }
            : {}),
          ...(initialized.address.locationUrl
            ? { locationUrl: initialized.address.locationUrl }
            : {}),
          // Si la ciudad del domicilio o la zona nombran un departamento ("Luján"), se busca ahí y
          // no en el de al lado (2026-11-30). La segunda línea (piso, depto) no viaja al mapa.
          placeHints: [initialized.address.city, geocodingSettings.zoneName],
          requestId: initialized.requestId,
          writtenAddress: initialized.address.writtenAddress,
        }),
      );
    } catch (error) {
      const errorCode =
        error instanceof GeocodingProviderError ? error.code : 'PROVIDER_UNAVAILABLE';
      const errorMessage =
        error instanceof GeocodingProviderError
          ? error.message.slice(0, 500)
          : 'The geocoding provider is unavailable';
      await this.database.transaction(async (transaction) => {
        await transaction
          .update(geocodingRequests)
          .set({ errorCode, errorMessage, status: 'FAILED', updatedAt: new Date() })
          .where(eq(geocodingRequests.id, initialized.requestId));
        await transaction
          .update(customerAddresses)
          .set({ geocodingStatus: 'NEEDS_LOCATION', updatedAt: new Date() })
          .where(eq(customerAddresses.id, addressId));
        await this.auditCustomerMutation(
          transaction,
          customerId,
          'customer.address_geocoding_failed',
          context,
          {
            metadata: {
              addressId,
              errorCode,
              geocodingRequestId: initialized.requestId,
              providerKey: this.geocodingProvider.key,
            },
          },
        );
      });
      return this.loadAddressGeocodingRequest(customerId, addressId, initialized.requestId);
    }

    /*
     * Sólo lugares de la ciudad, en cualquier camino que llegue hasta acá (el pedido, la ficha, el
     * asistente). Sin saber dónde queda la ciudad no se ofrece nada: la alternativa era listar la
     * misma calle en todo el país. Un enlace o coordenadas los eligió alguien mirando el mapa.
     */
    const found = candidates.length;
    if (!initialized.address.locationUrl) {
      const { area } = geocodingSettings;
      candidates = area ? candidates.filter((candidate) => isInCity(area, candidate)) : [];
    }
    const outsideCity = found - candidates.length;

    const status = candidates.length > 0 ? 'CANDIDATES' : 'NO_MATCH';
    await this.database.transaction(async (transaction) => {
      if (candidates.length > 0) {
        await transaction.insert(geocodingCandidates).values(
          candidates.map((candidate) => ({
            city: candidate.city,
            confidence: candidate.confidence.toString(),
            formattedAddress: candidate.formattedAddress,
            latitude: candidate.latitude.toString(),
            locationUrl: candidate.locationUrl,
            longitude: candidate.longitude.toString(),
            providerCandidateId: candidate.providerCandidateId,
            requestId: initialized.requestId,
            sector: candidate.sector,
          })),
        );
      }
      await transaction
        .update(geocodingRequests)
        .set({ errorCode: null, errorMessage: null, status, updatedAt: new Date() })
        .where(eq(geocodingRequests.id, initialized.requestId));
      await transaction
        .update(customerAddresses)
        .set({
          geocodingStatus: candidates.length > 0 ? 'CANDIDATES' : 'NEEDS_LOCATION',
          updatedAt: new Date(),
        })
        .where(eq(customerAddresses.id, addressId));
      await this.auditCustomerMutation(
        transaction,
        customerId,
        candidates.length > 0
          ? 'customer.address_geocoding_candidates_created'
          : 'customer.address_geocoding_no_match',
        context,
        {
          metadata: {
            addressId,
            candidateCount: candidates.length,
            geocodingRequestId: initialized.requestId,
            outsideCity,
            providerKey: this.geocodingProvider.key,
          },
        },
      );
    });

    return {
      ...(await this.loadAddressGeocodingRequest(customerId, addressId, initialized.requestId)),
      cityUnknown: !geocodingSettings.origin,
      outsideCity,
    };
  }

  public async getAddressGeocodingRequest(
    customerId: string,
    addressId: string,
    requestId: string,
  ) {
    return this.loadAddressGeocodingRequest(customerId, addressId, requestId);
  }

  public async confirmAddressGeocoding(
    customerId: string,
    addressId: string,
    requestId: string,
    input: AddressGeocodingConfirmInput,
    context: OperationsContext,
  ) {
    return this.database.transaction(async (transaction) => {
      const [request] = await transaction
        .select({ id: geocodingRequests.id, status: geocodingRequests.status })
        .from(geocodingRequests)
        .innerJoin(customerAddresses, eq(customerAddresses.id, geocodingRequests.addressId))
        .where(
          and(
            eq(geocodingRequests.id, requestId),
            eq(geocodingRequests.addressId, addressId),
            eq(customerAddresses.customerId, customerId),
          ),
        )
        .limit(1);
      if (!request) throw new OperationsNotFoundError('No se encontró la búsqueda de ubicación');
      if (!['CANDIDATES', 'NO_MATCH', 'FAILED'].includes(request.status)) {
        throw new OperationsConflictError('La solicitud de geocodificación no puede confirmarse.');
      }

      const [address] = await transaction
        .select()
        .from(customerAddresses)
        .where(and(eq(customerAddresses.id, addressId), eq(customerAddresses.active, true)))
        .limit(1);
      if (!address) throw new OperationsNotFoundError('No se encontró el domicilio del cliente');

      const [candidate] = input.candidateId
        ? await transaction
            .select()
            .from(geocodingCandidates)
            .where(
              and(
                eq(geocodingCandidates.id, input.candidateId),
                eq(geocodingCandidates.requestId, requestId),
              ),
            )
            .limit(1)
        : [undefined];
      if (input.candidateId && !candidate) {
        throw new OperationsNotFoundError('No se encontró la ubicación sugerida');
      }

      const latitude = input.latitude ?? (candidate ? Number(candidate.latitude) : undefined);
      const longitude = input.longitude ?? (candidate ? Number(candidate.longitude) : undefined);
      assertCoordinatePair(latitude, longitude);
      if (latitude === undefined || longitude === undefined) {
        throw new OperationsConflictError('La confirmación requiere coordenadas válidas.');
      }

      const [updated] = await transaction
        .update(customerAddresses)
        .set({
          city: input.city !== undefined ? input.city : (candidate?.city ?? address.city),
          geocodingStatus: 'CONFIRMED',
          latitude: latitude.toString(),
          locationUrl:
            input.locationUrl !== undefined
              ? input.locationUrl
              : (candidate?.locationUrl ?? address.locationUrl),
          longitude: longitude.toString(),
          operationalZone:
            input.operationalZone !== undefined ? input.operationalZone : address.operationalZone,
          sector: input.sector !== undefined ? input.sector : (candidate?.sector ?? address.sector),
          updatedAt: new Date(),
          // La dirección normalizada sólo pisa lo escrito si quien confirma lo pidió.
          writtenAddress: input.writtenAddress ?? address.writtenAddress,
        })
        .where(eq(customerAddresses.id, addressId))
        .returning();
      if (!updated) throw new Error('Address geocoding confirmation did not return a row');

      await transaction
        .update(geocodingRequests)
        .set({
          errorCode: null,
          errorMessage: null,
          selectedCandidateId: candidate?.id ?? null,
          status: 'CONFIRMED',
          updatedAt: new Date(),
        })
        .where(eq(geocodingRequests.id, requestId));
      await transaction
        .update(geocodingRequests)
        .set({ status: 'SUPERSEDED', updatedAt: new Date() })
        .where(
          and(
            eq(geocodingRequests.addressId, addressId),
            ne(geocodingRequests.id, requestId),
            inArray(geocodingRequests.status, ['PENDING', 'CANDIDATES', 'NO_MATCH', 'FAILED']),
          ),
        );
      await this.auditCustomerMutation(
        transaction,
        customerId,
        'customer.address_geocoding_confirmed',
        context,
        {
          after: { geocodingStatus: 'CONFIRMED' },
          before: { geocodingStatus: address.geocodingStatus },
          metadata: {
            addressId,
            correctedCoordinates: input.latitude !== undefined,
            geocodingRequestId: requestId,
            selectedCandidateId: candidate?.id ?? null,
          },
        },
      );
      await appendDomainEvent(transaction, {
        aggregateId: customerId,
        aggregateType: 'customer',
        correlationId: context.correlationId,
        name: 'CUSTOMER_ADDRESS_GEOCODED',
        payload: { addressId, customerId, geocodingRequestId: requestId },
      });
      return {
        ...updated,
        latitude: Number(updated.latitude),
        longitude: Number(updated.longitude),
      };
    });
  }

  public async rejectAddressGeocoding(
    customerId: string,
    addressId: string,
    requestId: string,
    reason: string,
    context: OperationsContext,
  ) {
    await this.database.transaction(async (transaction) => {
      const [request] = await transaction
        .select({ id: geocodingRequests.id, status: geocodingRequests.status })
        .from(geocodingRequests)
        .innerJoin(customerAddresses, eq(customerAddresses.id, geocodingRequests.addressId))
        .where(
          and(
            eq(geocodingRequests.id, requestId),
            eq(geocodingRequests.addressId, addressId),
            eq(customerAddresses.customerId, customerId),
          ),
        )
        .limit(1);
      if (!request) throw new OperationsNotFoundError('No se encontró la búsqueda de ubicación');
      if (['CONFIRMED', 'REJECTED', 'SUPERSEDED'].includes(request.status)) {
        throw new OperationsConflictError('La solicitud de geocodificación ya fue resuelta.');
      }
      await transaction
        .update(geocodingRequests)
        .set({ status: 'REJECTED', updatedAt: new Date() })
        .where(eq(geocodingRequests.id, requestId));
      await transaction
        .update(customerAddresses)
        .set({ geocodingStatus: 'NEEDS_LOCATION', updatedAt: new Date() })
        .where(eq(customerAddresses.id, addressId));
      await this.auditCustomerMutation(
        transaction,
        customerId,
        'customer.address_geocoding_rejected',
        context,
        { metadata: { addressId, geocodingRequestId: requestId, reason } },
      );
    });
    return this.loadAddressGeocodingRequest(customerId, addressId, requestId);
  }

  public async addCustomerPreference(
    customerId: string,
    input: { category: string; source: string; value: string },
    context: OperationsContext,
  ) {
    return this.database
      .transaction(async (transaction) => {
        await this.requireCustomer(transaction, customerId);
        const [created] = await transaction
          .insert(customerPreferences)
          .values({ customerId, ...input })
          .returning();
        if (!created) throw new Error('Preference creation did not return a row');
        await this.auditCustomerMutation(
          transaction,
          customerId,
          'customer.preference_added',
          context,
          {
            metadata: { category: input.category, preferenceId: created.id },
          },
        );
        return created;
      })
      .catch(translateDatabaseConflict);
  }

  public async updateCustomerPreference(
    customerId: string,
    preferenceId: string,
    input: {
      active?: boolean | undefined;
      category?: string | undefined;
      value?: string | undefined;
    },
    context: OperationsContext,
  ) {
    return this.database
      .transaction(async (transaction) => {
        const [updated] = await transaction
          .update(customerPreferences)
          .set({ ...input, updatedAt: new Date() })
          .where(
            and(
              eq(customerPreferences.id, preferenceId),
              eq(customerPreferences.customerId, customerId),
            ),
          )
          .returning();
        if (!updated)
          throw new OperationsNotFoundError('No se encontró la preferencia del cliente');
        await this.auditCustomerMutation(
          transaction,
          customerId,
          'customer.preference_updated',
          context,
          { metadata: { preferenceId } },
        );
        return updated;
      })
      .catch(translateDatabaseConflict);
  }

  public async addCustomerRestriction(
    customerId: string,
    input: { reason: string; type: string },
    context: OperationsContext,
  ) {
    return this.database.transaction(async (transaction) => {
      await this.requireCustomer(transaction, customerId);
      const [created] = await transaction
        .insert(customerRestrictions)
        .values({
          createdByUserId: context.actorUserId,
          customerId,
          reason: input.reason,
          type: input.type,
        })
        .returning();
      if (!created) throw new Error('Restriction creation did not return a row');
      await this.auditCustomerMutation(
        transaction,
        customerId,
        'customer.restriction_added',
        context,
        {
          metadata: { restrictionId: created.id, type: input.type },
        },
      );
      return created;
    });
  }

  public async updateCustomerRestriction(
    customerId: string,
    restrictionId: string,
    input: { active: boolean; reason?: string | undefined },
    context: OperationsContext,
  ) {
    return this.database.transaction(async (transaction) => {
      const [updated] = await transaction
        .update(customerRestrictions)
        .set({
          active: input.active,
          ...(input.reason ? { reason: input.reason } : {}),
          resolvedAt: input.active ? null : new Date(),
          resolvedByUserId: input.active ? null : context.actorUserId,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(customerRestrictions.id, restrictionId),
            eq(customerRestrictions.customerId, customerId),
          ),
        )
        .returning();
      if (!updated) throw new OperationsNotFoundError('No se encontró la restricción del cliente');
      await this.auditCustomerMutation(
        transaction,
        customerId,
        'customer.restriction_updated',
        context,
        { metadata: { active: String(input.active), restrictionId } },
      );
      return updated;
    });
  }

  public async listMessageTemplates() {
    return this.database.select().from(messageTemplates).orderBy(asc(messageTemplates.displayName));
  }

  public async upsertMessageTemplate(input: MessageTemplateInput, context: OperationsContext) {
    assertTemplateVariables(input.body, input.variables);
    return this.database.transaction(async (transaction) => {
      const [template] = await transaction
        .insert(messageTemplates)
        .values({
          ...input,
          createdByUserId: context.actorUserId,
          updatedByUserId: context.actorUserId,
          variables: [...input.variables],
        })
        .onConflictDoUpdate({
          set: {
            actionKey: input.actionKey,
            active: input.active,
            body: input.body,
            channel: input.channel,
            displayName: input.displayName,
            scopeReferenceId: input.scopeReferenceId,
            scopeType: input.scopeType,
            updatedAt: new Date(),
            updatedByUserId: context.actorUserId,
            variables: [...input.variables],
          },
          target: messageTemplates.key,
        })
        .returning();
      if (!template) throw new Error('Message template upsert did not return a row');
      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'message_template.upserted',
        actor: auditActor(context),
        after: { actionKey: template.actionKey, active: template.active, key: template.key },
        correlationId: context.correlationId,
        entityId: template.id,
        entityType: 'message_template',
        requestId: context.requestId,
        source: context.source,
      });
      await appendDomainEvent(transaction, {
        aggregateId: template.id,
        aggregateType: 'message_template',
        correlationId: context.correlationId,
        name: 'MESSAGE_TEMPLATE_UPSERTED',
        payload: { templateId: template.id },
      });
      return template;
    });
  }

  /**
   * Ubica la dirección de un pedido: la ordena, la busca en el mapa y, si el resultado es seguro y
   * cae dentro de la ciudad, la deja confirmada sin que nadie la mire.
   *
   * Existe porque `createRoute` sólo arma paradas con pedidos cuyo domicilio tiene coordenadas, y
   * un pedido que entró por email o planilla trae la dirección como texto y ningún domicilio
   * propio: quedaba afuera de la ruta sin que nada lo dijera. Acá se le crea el domicilio a partir
   * del texto del pedido —en la zona del pedido, o la única de la ciudad— y se lo ubica.
   *
   * Nunca pisa una ubicación que ya está: si el domicilio tiene coordenadas, no hace nada. Lo
   * dudoso (poca confianza, fuera de la ciudad) queda como candidatos para que lo resuelva una
   * persona, que es el mismo flujo de la ficha del cliente.
   */
  public async locateOrderAddress(
    orderId: string,
    rules: Pick<AutoAcceptRules, 'radiusKm' | 'threshold'>,
    context: OperationsContext,
    /**
     * Buscar de nuevo con una dirección corregida o con una ubicación pegada (enlace de Maps o
     * coordenadas). Se guarda en el pedido y en su domicilio, y el domicilio vuelve a buscarse
     * aunque ya tuviera coordenadas: es lo que se hace cuando la que encontró no era.
     */
    retry?: {
      address?: string | undefined;
      /** La zona que eligió una persona, cuando la dirección no alcanzaba para deducirla. */
      geographicZoneId?: string | undefined;
      locationUrl?: string | undefined;
    },
  ): Promise<LocateAddressResult> {
    const [order] = await this.database
      .select({
        customerId: orders.customerId,
        deliveryAddressId: orders.deliveryAddressId,
        geographicZoneId: orders.geographicZoneId,
        id: orders.id,
        locationUrl: orders.deliveryLocationUrlSnapshot,
        operatingSiteId: orders.operatingSiteId,
        snapshot: orders.deliveryAddressSnapshot,
        line2: orders.deliveryAddressLine2,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new OperationsNotFoundError('No se encontró el pedido');

    const newAddress = retry?.address?.trim().replace(/\s+/g, ' ');
    const newLocationUrl = retry?.locationUrl?.trim();
    if (newAddress || newLocationUrl) {
      await this.database.transaction(async (transaction) => {
        await transaction
          .update(orders)
          .set({
            ...(newAddress ? { deliveryAddressSnapshot: newAddress } : {}),
            ...(newLocationUrl ? { deliveryLocationUrlSnapshot: newLocationUrl } : {}),
            updatedAt: new Date(),
          })
          .where(eq(orders.id, orderId));
        if (order.deliveryAddressId) {
          await transaction
            .update(customerAddresses)
            .set({
              ...(newAddress ? { writtenAddress: newAddress } : {}),
              // Una dirección corregida sin enlace nuevo: el enlace viejo apuntaba a lo de antes.
              locationUrl: newLocationUrl ?? (newAddress ? null : undefined),
              geocodingStatus: 'NEEDS_LOCATION',
              latitude: null,
              longitude: null,
              updatedAt: new Date(),
            })
            .where(eq(customerAddresses.id, order.deliveryAddressId));
        }
        await this.auditCustomerMutation(
          transaction,
          order.customerId,
          'customer.address_relocated_from_order',
          context,
          {
            metadata: {
              ...(newAddress ? { address: newAddress } : {}),
              ...(newLocationUrl ? { locationUrl: newLocationUrl } : {}),
              orderId,
            },
          },
        );
      });
      if (newAddress) order.snapshot = newAddress;
      if (newLocationUrl) order.locationUrl = newLocationUrl;
    }

    let addressId = order.deliveryAddressId;
    if (addressId) {
      const [existing] = await this.database
        .select({
          latitude: customerAddresses.latitude,
          locationUrl: customerAddresses.locationUrl,
          longitude: customerAddresses.longitude,
        })
        .from(customerAddresses)
        .where(eq(customerAddresses.id, addressId))
        .limit(1);
      if (existing?.latitude !== null && existing?.longitude !== null && existing) {
        return {
          addressId,
          candidates: [],
          customerId: order.customerId,
          requestId: null,
          status: 'already_located',
        };
      }
      // El enlace de Maps que vino con el pedido (del correo, del WhatsApp) es la mejor pista que
      // hay: si el domicilio no tiene uno, se le pasa antes de buscar. Antes se ignoraba y el
      // ubicador buscaba sólo el texto.
      if (existing && !existing.locationUrl && order.locationUrl) {
        await this.database
          .update(customerAddresses)
          .set({ locationUrl: order.locationUrl, updatedAt: new Date() })
          .where(eq(customerAddresses.id, addressId));
      }
    } else {
      /*
       * La zona del pedido, la que acaba de elegir alguien, la única de la ciudad o la que nombra la
       * dirección ("…, General Roca"). Antes, con varias zonas, esto mandaba a la ficha del cliente,
       * donde el domicilio todavía no existía (2026-11-09).
       */
      const zones = await this.database
        .select({ displayName: geographicZones.displayName, id: geographicZones.id })
        .from(geographicZones)
        .where(
          and(
            eq(geographicZones.operatingSiteId, order.operatingSiteId),
            eq(geographicZones.active, true),
          ),
        )
        .orderBy(asc(geographicZones.displayName));
      if (retry?.geographicZoneId && !zones.some((zone) => zone.id === retry.geographicZoneId))
        throw new OperationsConflictError('La zona elegida no es de la ciudad del pedido');
      const zoneId =
        order.geographicZoneId ??
        retry?.geographicZoneId ??
        (zones.length === 1
          ? zones[0]?.id
          : zoneNamedInAddress(zones, order.snapshot, order.line2));
      if (!zoneId) {
        return {
          addressId: null,
          candidates: [],
          customerId: order.customerId,
          reason: 'La dirección no dice en qué zona está: abrí el pedido y elegila.',
          requestId: null,
          status: 'needs_zone',
          zones,
        };
      }
      addressId = await this.database.transaction(async (transaction) => {
        const [created] = await transaction
          .insert(customerAddresses)
          .values({
            customerId: order.customerId,
            geographicZoneId: zoneId,
            geocodingStatus: 'NEEDS_LOCATION',
            label: 'Pedido',
            locationUrl: order.locationUrl,
            source: 'order_locate',
            unit: order.line2,
            writtenAddress: order.snapshot,
          })
          .returning({ id: customerAddresses.id });
        if (!created) throw new Error('Address creation did not return a row');
        await transaction
          .update(orders)
          .set({
            deliveryAddressId: created.id,
            geographicZoneId: order.geographicZoneId ?? zoneId,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, orderId));
        await this.auditCustomerMutation(
          transaction,
          order.customerId,
          'customer.address_created_from_order',
          context,
          { metadata: { addressId: created.id, orderId } },
        );
        return created.id;
      });
    }

    return this.geocodeAndDecide(
      order.customerId,
      addressId,
      order.operatingSiteId,
      rules,
      context,
      `locate:${orderId}:${String(Date.now())}`,
      newLocationUrl,
    );
  }

  /**
   * Buscar en el mapa un domicilio y decidir: si el resultado es seguro y cae en la ciudad, queda
   * confirmado; si no, vuelven los candidatos para que elija una persona. Lo comparten "Ubicar
   * dirección" del pedido y el asistente de ubicaciones.
   */
  private async geocodeAndDecide(
    customerId: string,
    addressId: string,
    operatingSiteId: string,
    rules: Pick<AutoAcceptRules, 'radiusKm' | 'threshold'>,
    context: OperationsContext,
    idempotencyKey: string,
    /**
     * La ubicación que pegó una persona (enlace de Maps o coordenadas). Si el punto salió de ahí,
     * se confirma sin pasar por las reglas automáticas: lo eligió alguien mirando el mapa.
     */
    trustedLocationUrl?: string,
  ): Promise<LocateAddressResult> {
    const request = await this.requestAddressGeocoding(
      customerId,
      addressId,
      { idempotencyKey },
      context,
    );
    // Con las coordenadas, para ver en un mapa dónde cae cada candidato antes de elegirlo.
    const summarize = (candidates: typeof request.candidates) =>
      candidates.map((candidate) => ({
        confidence: candidate.confidence,
        formattedAddress: candidate.formattedAddress,
        id: candidate.id,
        latitude: Number(candidate.latitude),
        longitude: Number(candidate.longitude),
      }));
    let summary = request.candidates.map((candidate) => ({
      confidence: candidate.confidence,
      formattedAddress: candidate.formattedAddress,
      id: candidate.id,
      latitude: Number(candidate.latitude),
      longitude: Number(candidate.longitude),
    }));
    if (request.status === 'FAILED') {
      return {
        addressId,
        candidates: [],
        customerId: customerId,
        reason: 'El buscador de direcciones no respondió.',
        requestId: request.id,
        status: 'failed',
      };
    }
    if (request.candidates.length === 0) {
      const reason =
        'cityUnknown' in request && request.cityUnknown
          ? CITY_UNKNOWN_REASON
          : 'outsideCity' in request && request.outsideCity > 0
            ? OUTSIDE_CITY_REASON
            : undefined;
      return {
        addressId,
        candidates: [],
        customerId: customerId,
        ...(reason ? { reason } : {}),
        requestId: request.id,
        status: 'no_match',
      };
    }

    if (trustedLocationUrl) {
      const pinned = request.candidates.find(
        (candidate) => candidate.locationUrl === trustedLocationUrl,
      );
      if (pinned) {
        await this.confirmAddressGeocoding(
          customerId,
          addressId,
          request.id,
          { candidateId: pinned.id },
          context,
        );
        return {
          addressId,
          candidates: summary,
          customerId,
          requestId: request.id,
          status: 'located',
        };
      }
    }

    const stored = await this.storedGeocodingSettings(operatingSiteId);
    const area = await this.cityArea(operatingSiteId, stored?.radiusKm ?? rules.radiusKm);
    if (!area) {
      return {
        addressId,
        candidates: [],
        customerId,
        reason: CITY_UNKNOWN_REASON,
        requestId: request.id,
        status: 'no_match',
      };
    }
    const { origin, radiusKm } = area;
    /*
     * Sólo se ofrecen los lugares de la ciudad. Un candidato a cientos de kilómetros (la misma
     * calle en otra provincia) no es una opción: mostrarlo invitaba a elegirlo.
     */
    const nearby = request.candidates.filter((candidate) =>
      isInCity(area, {
        latitude: Number(candidate.latitude),
        longitude: Number(candidate.longitude),
      }),
    );
    if (nearby.length === 0) {
      return {
        addressId,
        candidates: [],
        customerId,
        reason: OUTSIDE_CITY_REASON,
        requestId: request.id,
        status: 'no_match',
      };
    }
    summary = summarize(nearby);

    if (stored && !stored.autoAccept) {
      return {
        addressId,
        candidates: summary,
        customerId: customerId,
        reason: 'La ciudad está configurada para revisar todas las ubicaciones a mano.',
        requestId: request.id,
        status: 'review',
      };
    }
    const decision = decideAutoAccept(
      nearby.map((candidate) => ({
        confidence: candidate.confidence,
        formattedAddress: candidate.formattedAddress,
        latitude: candidate.latitude,
        longitude: candidate.longitude,
        providerCandidateId: candidate.id,
      })),
      {
        origin,
        radiusKm,
        threshold: stored ? stored.confidenceThresholdPercent / 100 : rules.threshold,
      },
    );
    if (!decision.accept) {
      const reasons: Record<string, string> = {
        baja_confianza: 'El mapa no está seguro de esta dirección.',
        fuera_de_la_ciudad: 'El punto que encontró queda lejos de la ciudad.',
        sin_candidatos: 'No encontró la dirección.',
        sin_origen:
          'Es de las primeras direcciones de la ciudad: confirmala a mano y las siguientes se comparan con ella.',
      };
      return {
        addressId,
        candidates: summary,
        customerId: customerId,
        reason: reasons[decision.reason] ?? decision.reason,
        requestId: request.id,
        status: 'review',
      };
    }

    // El candidato se identificó con su id de base al armar la decisión.
    const candidateId = decision.candidate.providerCandidateId;
    await this.confirmAddressGeocoding(customerId, addressId, request.id, { candidateId }, context);
    return {
      addressId,
      candidates: summary,
      customerId: customerId,
      requestId: request.id,
      status: 'located',
    };
  }

  /**
   * Ubicar un domicilio de un cliente, sin pasar por un pedido: el asistente de ubicaciones.
   *
   * Con `retry`, guarda la dirección corregida o la ubicación pegada (un enlace de Maps o
   * coordenadas) y busca de nuevo aunque ya tuviera coordenadas.
   */
  public async locateCustomerAddress(
    customerId: string,
    addressId: string,
    rules: Pick<AutoAcceptRules, 'radiusKm' | 'threshold'>,
    context: OperationsContext,
    retry?: { address?: string | undefined; locationUrl?: string | undefined },
  ): Promise<LocateAddressResult> {
    const [address] = await this.database
      .select({
        latitude: customerAddresses.latitude,
        longitude: customerAddresses.longitude,
        operatingSiteId: geographicZones.operatingSiteId,
      })
      .from(customerAddresses)
      .innerJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
      .where(and(eq(customerAddresses.id, addressId), eq(customerAddresses.customerId, customerId)))
      .limit(1);
    if (!address) throw new OperationsNotFoundError('No se encontró el domicilio');

    const newAddress = retry?.address?.trim().replace(/\s+/g, ' ');
    const newLocationUrl = retry?.locationUrl?.trim();
    if (newAddress || newLocationUrl) {
      await this.database.transaction(async (transaction) => {
        await transaction
          .update(customerAddresses)
          .set({
            ...(newAddress ? { writtenAddress: newAddress } : {}),
            // Una dirección corregida sin enlace nuevo: el enlace viejo apuntaba a lo de antes.
            locationUrl: newLocationUrl ?? (newAddress ? null : undefined),
            geocodingStatus: 'NEEDS_LOCATION',
            latitude: null,
            longitude: null,
            updatedAt: new Date(),
          })
          .where(eq(customerAddresses.id, addressId));
        await this.auditCustomerMutation(
          transaction,
          customerId,
          'customer.address_relocated',
          context,
          {
            metadata: {
              ...(newAddress ? { address: newAddress } : {}),
              ...(newLocationUrl ? { locationUrl: newLocationUrl } : {}),
              addressId,
            },
          },
        );
      });
    } else if (address.latitude !== null && address.longitude !== null) {
      return { addressId, candidates: [], customerId, requestId: null, status: 'already_located' };
    }

    return this.geocodeAndDecide(
      customerId,
      addressId,
      address.operatingSiteId,
      rules,
      context,
      `locate-address:${addressId}:${String(Date.now())}`,
      newLocationUrl,
    );
  }

  /**
   * Los domicilios activos de clientes activos que no tienen ubicación, para el asistente.
   *
   * Primero los de quienes tienen pedidos en un período abierto (son los que salen en la próxima
   * hoja de ruta), después por el último pedido y por nombre. Con la cuenta total y las ubicadas,
   * para mostrar el avance.
   */
  /**
   * Los domicilios viejos con el detalle mezclado en la línea 1 ("Santa Rosa 31 Piso 12 Dpto C"):
   * la separación que se propone para cada uno (`splitAddressDetail`). Sólo los que todavía no
   * tienen línea 2; una persona elige cuáles aplicar.
   */
  public async listAddressDetailProposals(operatingSiteId: string | null) {
    const rows = await this.database
      .select({
        addressId: customerAddresses.id,
        customerId: customers.id,
        customerName: customers.displayName,
        writtenAddress: customerAddresses.writtenAddress,
      })
      .from(customerAddresses)
      .innerJoin(customers, eq(customers.id, customerAddresses.customerId))
      .innerJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
      .where(
        and(
          eq(customerAddresses.active, true),
          eq(customers.status, 'active'),
          sql`coalesce(trim(${customerAddresses.unit}), '') = ''`,
          operatingSiteId ? eq(geographicZones.operatingSiteId, operatingSiteId) : undefined,
        ),
      )
      .orderBy(asc(customers.displayName));
    return rows
      .flatMap((row) => {
        const split = splitAddressDetail(row.writtenAddress);
        return split.line2 ? [{ ...row, line1: split.line1, line2: split.line2 }] : [];
      })
      .slice(0, 500);
  }

  /**
   * Aplicar la separación a los domicilios elegidos: la línea 1 queda con calle, número y ciudad y
   * el detalle pasa a la línea 2. También a sus pedidos abiertos (borrador, confirmado o listo) que
   * tengan esa misma dirección sin línea 2. La ubicación ya encontrada no se toca.
   */
  public async applyAddressDetailSplit(addressIds: readonly string[], context: OperationsContext) {
    if (addressIds.length === 0) return { addresses: 0, orders: 0 };
    return this.database
      .transaction(async (transaction) => {
        const rows = await transaction
          .select({ id: customerAddresses.id, writtenAddress: customerAddresses.writtenAddress })
          .from(customerAddresses)
          .where(
            and(
              inArray(customerAddresses.id, [...addressIds]),
              sql`coalesce(trim(${customerAddresses.unit}), '') = ''`,
            ),
          );
        let addresses = 0;
        let ordersUpdated = 0;
        for (const row of rows) {
          // Se vuelve a calcular acá: lo que se guarda es lo que propone la regla, no lo que mande la pantalla.
          const split = splitAddressDetail(row.writtenAddress);
          if (!split.line2) continue;
          await transaction
            .update(customerAddresses)
            .set({ unit: split.line2, updatedAt: new Date(), writtenAddress: split.line1 })
            .where(eq(customerAddresses.id, row.id));
          addresses += 1;
          const touched = await transaction
            .update(orders)
            .set({
              deliveryAddressLine2: split.line2,
              deliveryAddressSnapshot: split.line1,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(orders.deliveryAddressId, row.id),
                inArray(orders.status, ['DRAFT', 'CONFIRMED', 'READY']),
                eq(orders.deliveryAddressSnapshot, row.writtenAddress),
                sql`coalesce(trim(${orders.deliveryAddressLine2}), '') = ''`,
              ),
            )
            .returning({ id: orders.id });
          ordersUpdated += touched.length;
        }
        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'customer_address.detail_split',
          actor: auditActor(context),
          after: { addresses, orders: ordersUpdated },
          correlationId: context.correlationId,
          entityId: context.requestId,
          entityType: 'customer_address_collection',
          metadata: { addressIds: [...addressIds] },
          requestId: context.requestId,
          source: context.source,
        });
        return { addresses, orders: ordersUpdated };
      })
      .catch(translateDatabaseConflict);
  }

  public async listUnlocatedAddresses(operatingSiteId: string | null, limit = 200) {
    const now = new Date().toISOString();
    const siteFilter = operatingSiteId
      ? sql`and z.operating_site_id = ${operatingSiteId}::uuid`
      : sql``;
    const raw = (await this.database.execute(sql`
      select a.id as address_id, a.customer_id, c.display_name as customer_name, a.label,
             a.written_address, a.location_url, a.geocoding_status, coalesce(nullif(trim(z.short_name), ''), z.display_name) as zone_name,
             n.display_name as neighborhood_name,
             (select count(*)::int from orders o
                join sales_cycles s on s.id = o.sales_cycle_id
                where o.delivery_address_id = a.id and o.status <> 'CANCELLED'
                  and s.close_at >= ${now}::timestamptz) as open_orders,
             (select max(o.created_at) from orders o where o.customer_id = a.customer_id)
               as last_order_at
      from customer_addresses a
      join customers c on c.id = a.customer_id
      join geographic_zones z on z.id = a.geographic_zone_id
      left join neighborhoods n on n.id = a.neighborhood_id
      where a.active = true and c.status = 'active' and a.latitude is null ${siteFilter}
      order by open_orders desc, last_order_at desc nulls last, c.display_name
      limit ${limit}`)) as unknown;
    const rows = (Array.isArray(raw) ? raw : (raw as { rows: unknown[] }).rows) as {
      address_id: string;
      customer_id: string;
      customer_name: string;
      geocoding_status: string;
      label: string;
      last_order_at: Date | string | null;
      location_url: string | null;
      neighborhood_name: string | null;
      open_orders: number | string;
      written_address: string;
      zone_name: string;
    }[];
    const countsRaw = (await this.database.execute(sql`
      select count(*)::int as total, count(a.latitude)::int as located
      from customer_addresses a
      join customers c on c.id = a.customer_id
      join geographic_zones z on z.id = a.geographic_zone_id
      where a.active = true and c.status = 'active' ${siteFilter}`)) as unknown;
    const [counts] = (
      Array.isArray(countsRaw) ? countsRaw : (countsRaw as { rows: unknown[] }).rows
    ) as Record<string, unknown>[];
    return {
      items: rows.map((row) => ({
        addressId: row.address_id,
        customerId: row.customer_id,
        customerName: row.customer_name,
        geocodingStatus: row.geocoding_status,
        label: row.label,
        lastOrderAt: row.last_order_at === null ? null : new Date(row.last_order_at),
        locationUrl: row.location_url,
        neighborhoodName: row.neighborhood_name,
        openOrders: Number(row.open_orders),
        writtenAddress: row.written_address,
        zoneName: row.zone_name,
      })),
      located: Number(counts?.located ?? 0),
      total: Number(counts?.total ?? 0),
    };
  }

  /**
   * El centro de las direcciones ya confirmadas de una ciudad, o null si todavía no hay ninguna.
   *
   * La mediana de cada coordenada y no el promedio: una dirección mal confirmada, lejos de las
   * demás, mueve un promedio pero no una mediana.
   */
  /**
   * El área donde se buscan las direcciones de una ciudad.
   *
   * Una "Referencia de la ciudad" con varias localidades separadas por punto y coma manda sobre
   * todo lo demás: es una región que un solo círculo no describe (el Alto Valle mide cien
   * kilómetros de punta a punta y cruza dos provincias). Vale lo que cae cerca de alguna de ellas.
   */
  private async cityArea(operatingSiteId: string, radiusKm: number): Promise<CityArea | null> {
    const stored = await this.storedGeocodingSettings(operatingSiteId);
    const names = (stored?.cityContext ?? '')
      .split(';')
      .map((name) => name.trim())
      .filter((name) => name.length > 0);
    if (names.length > 1 && this.placeFinder) {
      const localities = await this.placeFinder.findAll(names);
      if (localities.length > 0) {
        const mean = (values: number[]) =>
          values.reduce((sum, value) => sum + value, 0) / values.length;
        const origin = {
          latitude: mean(localities.map((point) => point.latitude)),
          longitude: mean(localities.map((point) => point.longitude)),
        };
        return {
          localities,
          origin,
          radiusKm:
            Math.ceil(Math.max(...localities.map((point) => distanceKm(origin, point)))) +
            LOCALITY_RADIUS_KM,
        };
      }
    }
    const origin = await this.cityOrigin(operatingSiteId);
    return origin ? { localities: null, origin, radiusKm } : null;
  }

  /**
   * Dónde queda la ciudad, para no buscar direcciones en todo el país.
   *
   * Primero el origen cargado. Después la "Referencia de la ciudad", que alguien escribió a
   * propósito. Después el centro de las direcciones ya confirmadas. Y si no hay nada de eso, los
   * nombres de sus zonas y el de la ciudad: así una ciudad nueva queda acotada sin configurar nada.
   */
  private async cityOrigin(
    operatingSiteId: string,
  ): Promise<{ latitude: number; longitude: number } | null> {
    const [site] = await this.database
      .select({
        displayName: operatingSites.displayName,
        latitude: operatingSites.originLatitude,
        longitude: operatingSites.originLongitude,
      })
      .from(operatingSites)
      .where(eq(operatingSites.id, operatingSiteId))
      .limit(1);
    if (!site) return null;
    if (site.latitude !== null && site.longitude !== null) {
      return { latitude: Number(site.latitude), longitude: Number(site.longitude) };
    }
    const stored = await this.storedGeocodingSettings(operatingSiteId);
    if (stored?.cityContext && !stored.cityContext.includes(';')) {
      const referenced = await this.placeFinder?.find([stored.cityContext]);
      if (referenced) return referenced;
    }
    const center = await this.confirmedAddressesCenter(operatingSiteId);
    if (center || !this.placeFinder) return center;
    const zones = await this.database
      .select({ displayName: geographicZones.displayName })
      .from(geographicZones)
      .where(
        and(eq(geographicZones.operatingSiteId, operatingSiteId), eq(geographicZones.active, true)),
      )
      .orderBy(asc(geographicZones.sortOrder), asc(geographicZones.displayName));
    return this.placeFinder.find([...zones.map((zone) => zone.displayName), site.displayName]);
  }

  private async confirmedAddressesCenter(operatingSiteId: string) {
    const rows = await this.database
      .select({ latitude: customerAddresses.latitude, longitude: customerAddresses.longitude })
      .from(customerAddresses)
      .innerJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
      .where(
        and(
          eq(geographicZones.operatingSiteId, operatingSiteId),
          eq(customerAddresses.geocodingStatus, 'CONFIRMED'),
          eq(customerAddresses.active, true),
        ),
      )
      .limit(200);
    const points = rows.flatMap((row) =>
      row.latitude !== null && row.longitude !== null
        ? [{ latitude: Number(row.latitude), longitude: Number(row.longitude) }]
        : [],
    );
    if (points.length === 0) return null;
    const median = (values: number[]) => {
      const sorted = [...values].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      return sorted.length % 2 === 1
        ? (sorted[middle] ?? 0)
        : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
    };
    return {
      latitude: median(points.map((point) => point.latitude)),
      longitude: median(points.map((point) => point.longitude)),
    };
  }

  /** Los ajustes guardados de la ciudad, o null si nunca se tocaron (valen los de por defecto). */
  private async storedGeocodingSettings(operatingSiteId: string) {
    const [row] = await this.database
      .select()
      .from(siteGeocodingSettings)
      .where(eq(siteGeocodingSettings.operatingSiteId, operatingSiteId))
      .limit(1);
    return row ?? null;
  }

  private async geocodingSettingsForZone(zoneId: string) {
    const [zone] = await this.database
      .select({
        displayName: geographicZones.displayName,
        operatingSiteId: geographicZones.operatingSiteId,
      })
      .from(geographicZones)
      .where(eq(geographicZones.id, zoneId))
      .limit(1);
    const stored = zone ? await this.storedGeocodingSettings(zone.operatingSiteId) : null;
    // Le dice al buscador en qué provincia y en qué recuadro buscar.
    const area = zone ? await this.cityArea(zone.operatingSiteId, stored?.radiusKm ?? 60) : null;
    return {
      area,
      // Una lista de localidades no orienta al normalizador: no dice en cuál de ellas está.
      cityContext: stored?.cityContext?.includes(';') ? null : (stored?.cityContext ?? null),
      origin: area?.origin ?? null,
      radiusKm: area?.radiusKm ?? stored?.radiusKm ?? 60,
      useAi: stored?.useAi ?? true,
      /** El nombre de la zona: en una región suele ser el de la localidad ("Plottier"). */
      zoneName: zone?.displayName ?? null,
    };
  }

  public async getGeocodingSettings(operatingSiteId: string) {
    const stored = await this.storedGeocodingSettings(operatingSiteId);
    return {
      autoAccept: stored?.autoAccept ?? true,
      cityContext: stored?.cityContext ?? null,
      confidenceThresholdPercent: stored?.confidenceThresholdPercent ?? 90,
      radiusKm: stored?.radiusKm ?? 60,
      useAi: stored?.useAi ?? true,
    };
  }

  /** Los días de reparto de una ciudad; sin fila guardada, ninguno (se reparte el día del cierre). */
  public async getDeliverySettings(
    operatingSiteId: string,
    // Dentro de una transacción se lee con ella: otra conexión esperaría a que termine.
    executor: Pick<Database, 'select'> = this.database,
  ) {
    const [stored] = await executor
      .select({
        defaultWeekday: siteDeliverySettings.defaultWeekday,
        orderZoneFromAddress: siteDeliverySettings.orderZoneFromAddress,
        routeEndAddress: siteDeliverySettings.routeEndAddress,
        routeEndLatitude: siteDeliverySettings.routeEndLatitude,
        routeEndLongitude: siteDeliverySettings.routeEndLongitude,
        routeStartAddress: siteDeliverySettings.routeStartAddress,
        routeStartLatitude: siteDeliverySettings.routeStartLatitude,
        routeStartLongitude: siteDeliverySettings.routeStartLongitude,
        weekdays: siteDeliverySettings.weekdays,
      })
      .from(siteDeliverySettings)
      .where(eq(siteDeliverySettings.operatingSiteId, operatingSiteId))
      .limit(1);
    const weekdays = [...new Set(stored?.weekdays ?? [])].sort((a, b) => a - b);
    const point = (address: string | null, latitude: string | null, longitude: string | null) =>
      address && latitude !== null && longitude !== null
        ? { address, latitude: Number(latitude), longitude: Number(longitude) }
        : null;
    return {
      defaultWeekday:
        stored?.defaultWeekday != null && weekdays.includes(stored.defaultWeekday)
          ? stored.defaultWeekday
          : (weekdays[0] ?? null),
      orderZoneFromAddress: stored?.orderZoneFromAddress ?? false,
      routeEnd: point(
        stored?.routeEndAddress ?? null,
        stored?.routeEndLatitude ?? null,
        stored?.routeEndLongitude ?? null,
      ),
      routeStart: point(
        stored?.routeStartAddress ?? null,
        stored?.routeStartLatitude ?? null,
        stored?.routeStartLongitude ?? null,
      ),
      weekdays,
    };
  }

  /**
   * Ubicar una dirección escrita (la salida o la llegada de una ruta): coordenadas pegadas, un link
   * de Google Maps o una dirección que se busca con el geocodificador de siempre, cerca del origen
   * de la ciudad. Toma el primer resultado; si no hay, lo dice para que se pruebe de otra forma.
   */
  public async locatePlace(
    text: string,
    operatingSiteId: string,
  ): Promise<{ address: string; latitude: number; longitude: number }> {
    const value = text.trim();
    const pasted = parsePastedCoordinates(value);
    if (pasted) return { address: value, ...pasted };
    if (/^https?:\/\//i.test(value)) {
      const fromLink = parseCoordinatesFromLocationUrl(value);
      if (fromLink) return { address: value, ...fromLink };
    }
    const [site] = await this.database
      .select({
        latitude: operatingSites.originLatitude,
        longitude: operatingSites.originLongitude,
      })
      .from(operatingSites)
      .where(eq(operatingSites.id, operatingSiteId))
      .limit(1);
    const candidates = await this.geocodingProvider
      .geocode({
        idempotencyKey: randomUUID(),
        ...(/^https?:\/\//i.test(value) ? { locationUrl: value } : {}),
        ...(site?.latitude != null && site.longitude != null
          ? { origin: { latitude: Number(site.latitude), longitude: Number(site.longitude) } }
          : {}),
        requestId: randomUUID(),
        writtenAddress: value,
      })
      .catch(() => []);
    const [best] = candidates;
    if (!best)
      throw new OperationsConflictError(
        `No pude ubicar "${value}". Probá con calle, número y ciudad, o pegá el link de Google Maps.`,
      );
    return { address: value, latitude: best.latitude, longitude: best.longitude };
  }

  public async updateDeliverySettings(
    operatingSiteId: string,
    input: {
      defaultWeekday: number | null;
      orderZoneFromAddress?: boolean | undefined;
      routeEndAddress?: string | undefined;
      routeStartAddress?: string | undefined;
      weekdays: readonly number[];
    },
    context: OperationsContext,
  ) {
    /*
     * La salida y la llegada por defecto: sólo se tocan si vienen. Vacío borra el punto; una
     * dirección se ubica antes de guardar, así un error de ubicación no deja la mitad guardada.
     */
    const points: Partial<typeof siteDeliverySettings.$inferInsert> = {};
    for (const [which, text] of [
      ['Start', input.routeStartAddress],
      ['End', input.routeEndAddress],
    ] as const) {
      if (text === undefined) continue;
      const place = text.trim() ? await this.locatePlace(text, operatingSiteId) : null;
      points[`route${which}Address`] = place?.address ?? null;
      points[`route${which}Latitude`] = place ? place.latitude.toFixed(6) : null;
      points[`route${which}Longitude`] = place ? place.longitude.toFixed(6) : null;
    }
    const before = await this.getDeliverySettings(operatingSiteId);
    // La regla de la zona sólo se toca si viene: guardar los días no la apaga.
    const zoneRule =
      input.orderZoneFromAddress === undefined
        ? {}
        : { orderZoneFromAddress: input.orderZoneFromAddress };
    const weekdays = [...new Set(input.weekdays)].filter((day) => day >= 0 && day <= 6).sort();
    const defaultWeekday =
      input.defaultWeekday !== null && weekdays.includes(input.defaultWeekday)
        ? input.defaultWeekday
        : (weekdays[0] ?? null);
    await this.database
      .insert(siteDeliverySettings)
      .values({ defaultWeekday, operatingSiteId, weekdays, ...points, ...zoneRule })
      .onConflictDoUpdate({
        set: { defaultWeekday, updatedAt: new Date(), weekdays, ...points, ...zoneRule },
        target: siteDeliverySettings.operatingSiteId,
      });
    const audit = new AuditService(new PostgresAuditSink(this.database));
    await audit.record({
      action: 'delivery.settings_updated',
      actor: auditActor(context),
      after: { defaultWeekday, weekdays, ...zoneRule },
      before,
      correlationId: context.correlationId,
      entityId: operatingSiteId,
      entityType: 'operating_site',
      requestId: context.requestId,
      source: context.source,
    });
    return this.getDeliverySettings(operatingSiteId);
  }

  /**
   * Las fechas de reparto que se pueden elegir para un menú en una ciudad, y la que va por
   * defecto: cada día de reparto configurado, desde el cierre del período.
   */
  public async deliveryOptionsForMenu(menuId: string, operatingSiteId: string) {
    const [menu] = await this.database
      .select({ closeAt: salesCycles.closeAt, cycleId: salesCycles.id })
      .from(weeklyMenus)
      .innerJoin(salesCycles, eq(salesCycles.id, weeklyMenus.salesCycleId))
      .where(eq(weeklyMenus.id, menuId))
      .limit(1);
    if (!menu) throw new OperationsNotFoundError('No se encontró el menú semanal');
    const settings = await this.getDeliverySettings(operatingSiteId);
    // El cierre de esta ciudad, que puede no ser el de la semana (2026-11-16).
    const closeAt = await this.siteCloseAt(
      this.database,
      menu.cycleId,
      operatingSiteId,
      menu.closeAt,
    );
    const options = deliveryOptions(closeAt, settings.weekdays);
    return {
      defaultDate: resolveDeliveryDate(options, null, settings.defaultWeekday),
      options,
      zoneFromAddress: settings.orderZoneFromAddress,
    };
  }

  /**
   * Lo que hay que despachar en un día: los pedidos no cancelados con esa fecha de entrega,
   * cuántos todavía no están en una hoja de ruta, cuántos siguen en borrador y cuántos no tienen
   * ubicación. Si ese día no hay nada, dice cuál es el próximo día con pedidos.
   */
  public async dispatchSummary(date: string, operatingSiteId?: string | null) {
    const scope = and(
      ne(orders.status, 'CANCELLED'),
      ...(operatingSiteId ? [eq(orders.operatingSiteId, operatingSiteId)] : []),
    );
    const [today] = await this.database
      .select({
        drafts: sql<number>`count(*) filter (where ${orders.status} = 'DRAFT')::int`,
        total: sql<number>`count(*)::int`,
        unlocated: sql<number>`count(*) filter (where ${customerAddresses.latitude} is null)::int`,
        unrouted: sql<number>`count(*) filter (where not exists (
          select 1 from delivery_stops s where s.order_id = ${orders.id}))::int`,
      })
      .from(orders)
      .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
      .where(and(scope, eq(orders.deliveryDate, date)));
    const [next] = await this.database
      .select({ date: orders.deliveryDate, total: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(scope, gt(orders.deliveryDate, date)))
      .groupBy(orders.deliveryDate)
      .orderBy(asc(orders.deliveryDate))
      .limit(1);
    const runsOfDay = await this.database
      .select({ id: deliveryRuns.id, label: deliveryRuns.label })
      .from(deliveryRuns)
      .where(
        and(
          eq(deliveryRuns.deliveryDate, date),
          ne(deliveryRuns.status, 'cancelled'),
          ...(operatingSiteId ? [eq(deliveryRuns.operatingSiteId, operatingSiteId)] : []),
        ),
      )
      .orderBy(desc(deliveryRuns.isDefault), asc(deliveryRuns.label));
    return {
      date,
      drafts: today?.drafts ?? 0,
      next: next ? { date: String(next.date), total: next.total } : null,
      runs: runsOfDay,
      total: today?.total ?? 0,
      unlocated: today?.unlocated ?? 0,
      unrouted: today?.unrouted ?? 0,
    };
  }

  /**
   * La plata del reparto de un día, por medio de pago. Lo que se rinde son los pedidos en efectivo
   * del reparto, sin cancelados. Los que están en borrador o ya marcados como cobrados cuentan y se
   * informan aparte. El pedido del cliente STOCK no se entrega ni se cobra.
   */
  public async dispatchMoney(date: string, operatingSiteId?: string | null) {
    const rows = await this.database
      .select({
        count: sql<number>`count(*)::int`,
        draftCount: sql<number>`count(*) filter (where ${orders.status} = 'DRAFT')::int`,
        isCash: orderIsCash,
        method: orders.paymentExpectation,
        paidCount: sql<number>`count(*) filter (where ${orders.paidAt} is not null)::int`,
        totalMinor: sql<string>`coalesce(sum(${orders.totalMinor}), 0)::bigint`,
      })
      .from(orders)
      .where(
        and(
          ne(orders.status, 'CANCELLED'),
          eq(orders.deliveryDate, date),
          notStockCustomer,
          ...(operatingSiteId ? [eq(orders.operatingSiteId, operatingSiteId)] : []),
        ),
      )
      .groupBy(orders.paymentExpectation)
      .orderBy(asc(orders.paymentExpectation));
    const byMethod = rows.map((row) => ({
      count: row.count,
      draftCount: row.draftCount,
      isCash: Boolean(row.isCash),
      method: row.method,
      paidCount: row.paidCount,
      totalMinor: Number(row.totalMinor),
    }));
    const cash = byMethod.filter((row) => row.isCash);
    const sum = (key: 'count' | 'draftCount' | 'paidCount' | 'totalMinor') =>
      cash.reduce((total, row) => total + row[key], 0);
    return {
      byMethod,
      cash: {
        count: sum('count'),
        draftCount: sum('draftCount'),
        paidCount: sum('paidCount'),
        totalMinor: sum('totalMinor'),
      },
      date,
    };
  }

  /**
   * Los repartos de una ciudad (o de todas) desde una fecha, con lo que hace falta para decidir:
   * pedidos, viandas por variedad, cuántos siguen en borrador, cuántos no tienen ubicación ni medio
   * de pago, y cuántas hojas salieron. También cuántos pedidos de esas fechas quedaron sin reparto.
   */
  public async listDeliveryRuns(operatingSiteId: string | null, fromDate: string) {
    const runs = await this.database
      .select({
        autoCreated: deliveryRuns.autoCreated,
        deliveryDate: deliveryRuns.deliveryDate,
        id: deliveryRuns.id,
        isDefault: deliveryRuns.isDefault,
        label: deliveryRuns.label,
        notes: deliveryRuns.notes,
        operatingSiteId: deliveryRuns.operatingSiteId,
        status: deliveryRuns.status,
        timeWindow: deliveryRuns.timeWindow,
      })
      .from(deliveryRuns)
      .where(
        and(
          gte(deliveryRuns.deliveryDate, fromDate),
          ne(deliveryRuns.status, 'cancelled'),
          ...(operatingSiteId ? [eq(deliveryRuns.operatingSiteId, operatingSiteId)] : []),
        ),
      )
      .orderBy(
        asc(deliveryRuns.deliveryDate),
        desc(deliveryRuns.isDefault),
        asc(deliveryRuns.label),
      );
    const ids = runs.map((run) => run.id);
    const stats =
      ids.length === 0
        ? []
        : await this.database
            .select({
              drafts: sql<number>`count(*) filter (where ${orders.status} = 'DRAFT')::int`,
              noPayment: sql<number>`count(*) filter (where coalesce(trim(${orders.paymentExpectation}), '') = '')::int`,
              orders: sql<number>`count(*)::int`,
              runId: orders.deliveryRunId,
              unlocated: sql<number>`count(*) filter (where ${customerAddresses.latitude} is null)::int`,
            })
            .from(orders)
            .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
            .where(and(inArray(orders.deliveryRunId, ids), ne(orders.status, 'CANCELLED')))
            .groupBy(orders.deliveryRunId);
    const items =
      ids.length === 0
        ? []
        : await this.database
            .select({
              familyName: orderItems.productNameSnapshot,
              label: sql<string>`trim(${orderItems.productNameSnapshot} || ' ' || ${orderItems.variantSnapshot})`,
              runId: orders.deliveryRunId,
              variantName: orderItems.variantSnapshot,
              units: sql<number>`sum(${orderItems.quantityUnits})::int`,
            })
            .from(orderItems)
            .innerJoin(orders, eq(orders.id, orderItems.orderId))
            /*
             * Las viandas del reparto son lo que se cocina para él: un borrador todavía no
             * (2026-11-17). Sumaba todo lo no cancelado, y un borrador aparecía como producción
             * antes de confirmarse. Los borradores siguen contados aparte, como aviso.
             */
            .where(
              and(
                inArray(orders.deliveryRunId, ids),
                inArray(orders.status, ['CONFIRMED', 'READY', 'DELIVERED']),
              ),
            )
            .groupBy(
              orders.deliveryRunId,
              orderItems.productNameSnapshot,
              orderItems.variantSnapshot,
            );
    const routes =
      ids.length === 0
        ? []
        : await this.database
            .select({ runId: deliveryRoutes.deliveryRunId, total: sql<number>`count(*)::int` })
            .from(deliveryRoutes)
            .where(inArray(deliveryRoutes.deliveryRunId, ids))
            .groupBy(deliveryRoutes.deliveryRunId);
    const [sinReparto] = await this.database
      .select({ total: sql<number>`count(*)::int` })
      .from(orders)
      .where(
        and(
          isNull(orders.deliveryRunId),
          ne(orders.status, 'CANCELLED'),
          gte(orders.deliveryDate, fromDate),
          ...(operatingSiteId ? [eq(orders.operatingSiteId, operatingSiteId)] : []),
        ),
      );
    return {
      runs: runs.map((run) => {
        const stat = stats.find((row) => row.runId === run.id);
        return {
          ...run,
          deliveryDate: String(run.deliveryDate),
          drafts: stat?.drafts ?? 0,
          noPayment: stat?.noPayment ?? 0,
          orders: stat?.orders ?? 0,
          routes: routes.find((row) => row.runId === run.id)?.total ?? 0,
          unlocated: stat?.unlocated ?? 0,
          varieties: items
            .filter((row) => row.runId === run.id)
            // La jerarquía de productos (PRODUCT_ORDER.md), no por cantidad.
            .sort(compareProducts)
            .map((row) => ({ label: row.label, units: row.units })),
        };
      }),
      unassigned: sinReparto?.total ?? 0,
    };
  }

  /** Un reparto a mano: una salida extra, o separar mañana y tarde (regla 2). */
  public async createDeliveryRun(
    operatingSiteId: string,
    input: {
      deliveryDate: string;
      isDefault?: boolean | undefined;
      label?: string | undefined;
      timeWindow?: string | null | undefined;
    },
    context: OperationsContext,
  ) {
    return this.database.transaction(async (transaction) => {
      const [otro] = await transaction
        .select({ id: deliveryRuns.id })
        .from(deliveryRuns)
        .where(
          and(
            eq(deliveryRuns.operatingSiteId, operatingSiteId),
            eq(deliveryRuns.deliveryDate, input.deliveryDate),
            eq(deliveryRuns.isDefault, true),
            ne(deliveryRuns.status, 'cancelled'),
          ),
        )
        .limit(1);
      const isDefault = input.isDefault ?? !otro;
      if (isDefault && otro) {
        await transaction
          .update(deliveryRuns)
          .set({ isDefault: false })
          .where(eq(deliveryRuns.id, otro.id));
      }
      const [created] = await transaction
        .insert(deliveryRuns)
        .values({
          createdByUserId: context.actorUserId ?? null,
          deliveryDate: input.deliveryDate,
          isDefault,
          label: input.label?.trim() || runLabel(input.deliveryDate),
          operatingSiteId,
          timeWindow: input.timeWindow?.trim() || null,
        })
        .returning({ id: deliveryRuns.id });
      if (!created) throw new Error('Delivery run creation did not return a row');
      await new AuditService(new PostgresAuditSink(transaction)).record({
        action: 'delivery_run.created',
        actor: auditActor(context),
        after: { deliveryDate: input.deliveryDate, isDefault, label: input.label ?? null },
        correlationId: context.correlationId,
        entityId: created.id,
        entityType: 'delivery_run',
        requestId: context.requestId,
        source: context.source,
      });
      return created;
    });
  }

  /**
   * Cambiar nombre, franja, "de siempre" o fecha de un reparto.
   *
   * Cambiar la fecha mueve todos sus pedidos a la nueva (regla 3), cada uno auditado. Con hojas ya
   * publicadas no se mueve: primero se despublican. Fuera de los días de reparto de la ciudad se
   * permite y se avisa (`outsideDeliveryDays`). Devuelve los pedidos movidos, con el teléfono del
   * cliente, para ofrecer el aviso de cambio de fecha (nunca se manda solo).
   */
  public async updateDeliveryRun(
    runId: string,
    input: {
      deliveryDate?: string | undefined;
      isDefault?: boolean | undefined;
      label?: string | undefined;
      timeWindow?: string | null | undefined;
    },
    context: OperationsContext,
  ) {
    return this.database.transaction(async (transaction) => {
      const [run] = await transaction
        .select()
        .from(deliveryRuns)
        .where(eq(deliveryRuns.id, runId))
        .for('update')
        .limit(1);
      if (!run) throw new OperationsNotFoundError('No se encontró el reparto');
      const before = {
        deliveryDate: String(run.deliveryDate),
        isDefault: run.isDefault,
        label: run.label,
        timeWindow: run.timeWindow,
      };
      const nuevaFecha =
        input.deliveryDate !== undefined && input.deliveryDate !== String(run.deliveryDate)
          ? input.deliveryDate
          : null;

      if (nuevaFecha) {
        const [publicada] = await transaction
          .select({ id: deliveryRoutes.id })
          .from(deliveryRoutes)
          .where(
            and(eq(deliveryRoutes.deliveryRunId, runId), eq(deliveryRoutes.status, 'published')),
          )
          .limit(1);
        if (publicada) {
          throw new OperationsConflictError(
            'El reparto tiene hojas de ruta publicadas: despublicalas antes de cambiarle la fecha.',
          );
        }
      }
      const fecha = nuevaFecha ?? String(run.deliveryDate);
      const isDefault = input.isDefault ?? run.isDefault;
      if (isDefault && (input.isDefault === true || nuevaFecha)) {
        // Uno solo "de siempre" por ciudad y día.
        await transaction
          .update(deliveryRuns)
          .set({ isDefault: false })
          .where(
            and(
              eq(deliveryRuns.operatingSiteId, run.operatingSiteId),
              eq(deliveryRuns.deliveryDate, fecha),
              ne(deliveryRuns.id, runId),
            ),
          );
      }
      await transaction
        .update(deliveryRuns)
        .set({
          deliveryDate: fecha,
          isDefault,
          ...(input.label !== undefined ? { label: input.label.trim() || runLabel(fecha) } : {}),
          // Un reparto creado solo y renombrado a mano ya no se borra solo.
          ...(input.label !== undefined ? { autoCreated: false } : {}),
          ...(input.timeWindow !== undefined
            ? { timeWindow: input.timeWindow?.trim() || null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(deliveryRuns.id, runId));

      let moved: {
        customerName: string;
        orderId: string;
        phone: string | null;
        publicNumber: string;
      }[] = [];
      if (nuevaFecha) {
        const pedidos = await transaction
          .update(orders)
          .set({ deliveryDate: nuevaFecha, updatedAt: new Date() })
          .where(and(eq(orders.deliveryRunId, runId), ne(orders.status, 'CANCELLED')))
          .returning({
            customerId: orders.customerId,
            id: orders.id,
            publicNumber: orders.publicNumber,
          });
        // Las rutas en borrador del reparto se van con él: ya no son de ese día.
        await transaction
          .update(deliveryRoutes)
          .set({ deliveryDate: nuevaFecha, updatedAt: new Date() })
          .where(and(eq(deliveryRoutes.deliveryRunId, runId), eq(deliveryRoutes.status, 'draft')));
        const audit = new AuditService(new PostgresAuditSink(transaction));
        for (const pedido of pedidos) {
          await audit.record({
            action: 'order.rescheduled',
            actor: auditActor(context),
            after: { deliveryDate: nuevaFecha },
            before: { deliveryDate: String(run.deliveryDate) },
            correlationId: context.correlationId,
            entityId: pedido.id,
            entityType: 'order',
            metadata: { deliveryRunId: runId },
            requestId: context.requestId,
            source: context.source,
          });
        }
        moved = await this.customersToNotify(transaction, pedidos);
      }

      await new AuditService(new PostgresAuditSink(transaction)).record({
        action: nuevaFecha ? 'delivery_run.rescheduled' : 'delivery_run.updated',
        actor: auditActor(context),
        after: {
          deliveryDate: fecha,
          isDefault,
          label: input.label ?? run.label,
          movedOrders: moved.length,
          timeWindow: input.timeWindow ?? run.timeWindow,
        },
        before,
        correlationId: context.correlationId,
        entityId: runId,
        entityType: 'delivery_run',
        requestId: context.requestId,
        source: context.source,
      });

      const settings = await this.getDeliverySettings(run.operatingSiteId, transaction);
      return {
        moved,
        outsideDeliveryDays:
          nuevaFecha !== null &&
          settings.weekdays.length > 0 &&
          !settings.weekdays.includes(weekdayOf(nuevaFecha)),
      };
    });
  }

  /**
   * A quién avisar de un cambio de fecha: el cliente de cada pedido, con su WhatsApp (o su teléfono)
   * para abrir el mensaje. Nunca se manda solo.
   */
  private async customersToNotify(
    executor: Pick<Database, 'select'>,
    pedidos: readonly { customerId: string; id: string; publicNumber: string }[],
  ) {
    if (pedidos.length === 0) return [];
    const clientes = await executor
      .select({
        customerId: customers.id,
        displayName: customers.displayName,
        type: customerIdentities.type,
        value: customerIdentities.valueDisplay,
      })
      .from(customers)
      .leftJoin(
        customerIdentities,
        and(
          eq(customerIdentities.customerId, customers.id),
          eq(customerIdentities.active, true),
          inArray(customerIdentities.type, ['whatsapp', 'phone']),
        ),
      )
      .where(
        inArray(
          customers.id,
          pedidos.map((pedido) => pedido.customerId),
        ),
      );
    return pedidos.map((pedido) => {
      const delCliente = clientes.filter((cliente) => cliente.customerId === pedido.customerId);
      return {
        customerName: delCliente[0]?.displayName ?? '',
        orderId: pedido.id,
        phone:
          delCliente.find((cliente) => cliente.type === 'whatsapp')?.value ??
          delCliente.find((cliente) => cliente.value)?.value ??
          null,
        publicNumber: pedido.publicNumber,
      };
    });
  }

  /** Los pedidos de una lista (los de un reparto, o los sin reparto), para verlos por barrio. */
  private async runOrders(where: ReturnType<typeof and>) {
    const rows = await this.database
      .select({
        customerName: customers.displayName,
        deliveryAddress: orders.deliveryAddressSnapshot,
        deliveryDate: orders.deliveryDate,
        deliveryRunId: orders.deliveryRunId,
        id: orders.id,
        items: sql<string>`coalesce((
          select string_agg(trim(i.product_name_snapshot || ' ' || i.variant_snapshot)
            || ' × ' || i.quantity_units::text, ' + ' order by i.product_name_snapshot)
          from order_items i where i.order_id = ${orders.id}
        ), '')`,
        located: sql<boolean>`${customerAddresses.latitude} is not null`,
        neighborhood: neighborhoods.displayName,
        paymentExpectation: orders.paymentExpectation,
        publicNumber: orders.publicNumber,
        status: orders.status,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
      .leftJoin(neighborhoods, eq(neighborhoods.id, customerAddresses.neighborhoodId))
      .where(where)
      .orderBy(asc(neighborhoods.displayName), asc(customers.displayName));
    return rows.map((row) => ({
      ...row,
      deliveryDate: String(row.deliveryDate),
      located: Boolean(row.located),
    }));
  }

  /** Un reparto con sus pedidos (fase 2: el detalle, agrupado por barrio en la pantalla). */
  public async getDeliveryRun(runId: string) {
    const [run] = await this.database
      .select({
        deliveryDate: deliveryRuns.deliveryDate,
        id: deliveryRuns.id,
        label: deliveryRuns.label,
        operatingSiteId: deliveryRuns.operatingSiteId,
        status: deliveryRuns.status,
      })
      .from(deliveryRuns)
      .where(eq(deliveryRuns.id, runId))
      .limit(1);
    if (!run) throw new OperationsNotFoundError('No se encontró el reparto');
    return {
      ...run,
      deliveryDate: String(run.deliveryDate),
      orders: await this.runOrders(
        and(eq(orders.deliveryRunId, runId), ne(orders.status, 'CANCELLED')),
      ),
    };
  }

  /** Los pedidos desde una fecha que no están en ningún reparto, para asignarlos. */
  public async listUnassignedOrders(operatingSiteId: string | null, fromDate: string) {
    return this.runOrders(
      and(
        isNull(orders.deliveryRunId),
        ne(orders.status, 'CANCELLED'),
        gte(orders.deliveryDate, fromDate),
        ...(operatingSiteId ? [eq(orders.operatingSiteId, operatingSiteId)] : []),
      ),
    );
  }

  /**
   * Mover pedidos a un reparto (regla 4): pasan a su fecha, cada uno auditado. Se puede mover a un
   * reparto con la lista cerrada —es una decisión explícita—, no a uno cerrado o cancelado. Los
   * pedidos que cambian de fecha vuelven con su cliente, para ofrecer el aviso.
   */
  public async moveOrdersToRun(
    runId: string,
    orderIds: readonly string[],
    context: OperationsContext,
  ) {
    return this.database.transaction(async (transaction) => {
      const [run] = await transaction
        .select({
          deliveryDate: deliveryRuns.deliveryDate,
          operatingSiteId: deliveryRuns.operatingSiteId,
          status: deliveryRuns.status,
        })
        .from(deliveryRuns)
        .where(eq(deliveryRuns.id, runId))
        .limit(1);
      if (!run) throw new OperationsNotFoundError('No se encontró el reparto');
      if (run.status === 'closed' || run.status === 'cancelled') {
        throw new OperationsConflictError('El reparto ya está cerrado: elegí otro.');
      }
      const fecha = String(run.deliveryDate);
      const pedidos = await transaction
        .select({
          customerId: orders.customerId,
          deliveryDate: orders.deliveryDate,
          deliveryRunId: orders.deliveryRunId,
          id: orders.id,
          operatingSiteId: orders.operatingSiteId,
          publicNumber: orders.publicNumber,
        })
        .from(orders)
        .where(and(inArray(orders.id, [...orderIds]), ne(orders.status, 'CANCELLED')));
      const otraCiudad = pedidos.find((pedido) => pedido.operatingSiteId !== run.operatingSiteId);
      if (otraCiudad) {
        throw new OperationsConflictError(
          `El pedido ${otraCiudad.publicNumber} es de otra ciudad: no puede ir en este reparto.`,
        );
      }
      const audit = new AuditService(new PostgresAuditSink(transaction));
      for (const pedido of pedidos) {
        if (pedido.deliveryRunId === runId) continue;
        await transaction
          .update(orders)
          .set({ deliveryDate: fecha, deliveryRunId: runId, updatedAt: new Date() })
          .where(eq(orders.id, pedido.id));
        await audit.record({
          action: 'order.moved_to_run',
          actor: auditActor(context),
          after: { deliveryDate: fecha, deliveryRunId: runId },
          before: {
            deliveryDate: String(pedido.deliveryDate),
            deliveryRunId: pedido.deliveryRunId,
          },
          correlationId: context.correlationId,
          entityId: pedido.id,
          entityType: 'order',
          requestId: context.requestId,
          source: context.source,
        });
        await dropEmptyAutoRun(transaction, pedido.deliveryRunId);
      }
      const conOtraFecha = pedidos.filter((pedido) => String(pedido.deliveryDate) !== fecha);
      return {
        moved: await this.customersToNotify(transaction, conOtraFecha),
        total: pedidos.filter((pedido) => pedido.deliveryRunId !== runId).length,
      };
    });
  }

  /**
   * Consolidar (cerrar la lista) o reabrir un reparto (regla 5). Al consolidar, lo que entre después
   * con esa fecha queda "sin reparto" en lugar de colarse. Devuelve lo que falta resolver.
   */
  public async setDeliveryRunConsolidated(
    runId: string,
    consolidated: boolean,
    context: OperationsContext,
  ) {
    const [run] = await this.database
      .select({ status: deliveryRuns.status })
      .from(deliveryRuns)
      .where(eq(deliveryRuns.id, runId))
      .limit(1);
    if (!run) throw new OperationsNotFoundError('No se encontró el reparto');
    const desde = consolidated ? 'planned' : 'consolidated';
    if (run.status !== desde) {
      throw new OperationsConflictError(
        consolidated
          ? 'Sólo se puede cerrar la lista de un reparto abierto.'
          : 'Sólo se puede reabrir un reparto con la lista cerrada.',
      );
    }
    await this.database
      .update(deliveryRuns)
      .set({
        consolidatedAt: consolidated ? new Date() : null,
        // Un reparto que se cerró a mano ya no se borra solo.
        autoCreated: false,
        status: consolidated ? 'consolidated' : 'planned',
        updatedAt: new Date(),
      })
      .where(eq(deliveryRuns.id, runId));
    await new AuditService(new PostgresAuditSink(this.database)).record({
      action: consolidated ? 'delivery_run.consolidated' : 'delivery_run.reopened',
      actor: auditActor(context),
      after: { status: consolidated ? 'consolidated' : 'planned' },
      before: { status: run.status },
      correlationId: context.correlationId,
      entityId: runId,
      entityType: 'delivery_run',
      requestId: context.requestId,
      source: context.source,
    });
    const pedidos = await this.runOrders(
      and(eq(orders.deliveryRunId, runId), ne(orders.status, 'CANCELLED')),
    );
    return {
      drafts: pedidos.filter((pedido) => pedido.status === 'DRAFT').length,
      noPayment: pedidos.filter((pedido) => !pedido.paymentExpectation.trim()).length,
      orders: pedidos.length,
      unlocated: pedidos.filter((pedido) => !pedido.located).length,
    };
  }

  /** Borrar un reparto: sólo si no tiene pedidos ni hojas. */
  public async deleteDeliveryRun(runId: string, context: OperationsContext) {
    return this.database.transaction(async (transaction) => {
      const [pedido] = await transaction
        .select({ id: orders.id })
        .from(orders)
        .where(eq(orders.deliveryRunId, runId))
        .limit(1);
      if (pedido) {
        throw new OperationsConflictError(
          'El reparto tiene pedidos: movelos a otro reparto antes de borrarlo.',
        );
      }
      const [hoja] = await transaction
        .select({ id: deliveryRoutes.id })
        .from(deliveryRoutes)
        .where(eq(deliveryRoutes.deliveryRunId, runId))
        .limit(1);
      if (hoja)
        throw new OperationsConflictError('El reparto tiene hojas de ruta: borralas primero.');
      const [borrado] = await transaction
        .delete(deliveryRuns)
        .where(eq(deliveryRuns.id, runId))
        .returning({ id: deliveryRuns.id });
      if (!borrado) throw new OperationsNotFoundError('No se encontró el reparto');
      await new AuditService(new PostgresAuditSink(transaction)).record({
        action: 'delivery_run.deleted',
        actor: auditActor(context),
        correlationId: context.correlationId,
        entityId: runId,
        entityType: 'delivery_run',
        requestId: context.requestId,
        source: context.source,
      });
    });
  }

  public async updateGeocodingSettings(
    operatingSiteId: string,
    input: {
      autoAccept: boolean;
      cityContext: string | null;
      confidenceThresholdPercent: number;
      radiusKm: number;
      useAi: boolean;
    },
    context: OperationsContext,
  ) {
    const before = await this.getGeocodingSettings(operatingSiteId);
    const cityContext = input.cityContext?.trim() ? input.cityContext.trim() : null;
    await this.database
      .insert(siteGeocodingSettings)
      .values({ ...input, cityContext, operatingSiteId })
      .onConflictDoUpdate({
        set: { ...input, cityContext, updatedAt: new Date() },
        target: siteGeocodingSettings.operatingSiteId,
      });
    const audit = new AuditService(new PostgresAuditSink(this.database));
    await audit.record({
      action: 'geocoding.settings_updated',
      actor: auditActor(context),
      after: { ...input, cityContext },
      before,
      correlationId: context.correlationId,
      entityId: operatingSiteId,
      entityType: 'operating_site',
      requestId: context.requestId,
      source: context.source,
    });
    return this.getGeocodingSettings(operatingSiteId);
  }

  /**
   * Cómo le fue a la ubicación de direcciones en los últimos días, para ajustar el umbral con datos
   * y no a ojo: cuántas solicitudes terminaron confirmadas, cuántas no encontraron nada, y lo que
   * gastó la IA (llamadas, tokens y demora). La IA se cuenta de todo el sistema, no por ciudad.
   */
  public async geocodingMetrics(operatingSiteId: string, days: number) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const byStatus = await this.database
      .select({ count: sql<number>`count(*)::int`, status: geocodingRequests.status })
      .from(geocodingRequests)
      .innerJoin(customerAddresses, eq(customerAddresses.id, geocodingRequests.addressId))
      .innerJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
      .where(
        and(
          eq(geographicZones.operatingSiteId, operatingSiteId),
          gte(geocodingRequests.createdAt, since),
        ),
      )
      .groupBy(geocodingRequests.status);
    const count = (...statuses: string[]) =>
      byStatus
        .filter((row) => statuses.includes(row.status))
        .reduce((total, row) => total + row.count, 0);
    const [ai] = await this.database
      .select({
        averageLatencyMs: sql<number | null>`avg(${aiExecutions.latencyMs})::float`,
        calls: sql<number>`count(*)::int`,
        failed: sql<number>`count(*) filter (where ${aiExecutions.status} = 'error')::int`,
        inputTokens: sql<number>`coalesce(sum(${aiExecutions.inputTokens}), 0)::int`,
        outputTokens: sql<number>`coalesce(sum(${aiExecutions.outputTokens}), 0)::int`,
      })
      .from(aiExecutions)
      .where(
        and(eq(aiExecutions.taskKey, 'normalize_address'), gte(aiExecutions.createdAt, since)),
      );
    return {
      ai: {
        averageLatencyMs:
          ai?.averageLatencyMs === null || ai === undefined
            ? null
            : Math.round(ai.averageLatencyMs ?? 0),
        calls: ai?.calls ?? 0,
        failed: ai?.failed ?? 0,
        inputTokens: ai?.inputTokens ?? 0,
        outputTokens: ai?.outputTokens ?? 0,
      },
      days,
      requests: {
        confirmed: count('CONFIRMED'),
        failed: count('FAILED'),
        noMatch: count('NO_MATCH'),
        pending: count('CANDIDATES', 'PENDING'),
        total: byStatus.reduce((total, row) => total + row.count, 0),
      },
    };
  }
  /** La única zona activa de una ciudad, o null si hay más de una (o ninguna). */
  /**
   * El domicilio del cliente para una dirección escrita en un pedido: el que ya tiene con ese mismo
   * texto, o uno nuevo. Devuelve `undefined` si no hay zona con qué crearlo.
   */
  private async addressForTypedDelivery(
    transaction: DatabaseTransaction,
    input: {
      customerId: string;
      line2: string | null;
      locationUrl: string | null;
      operatingSiteId: string | null;
      writtenAddress: string;
      zoneId: string | null;
    },
  ): Promise<string | undefined> {
    const [same] = await transaction
      .select({ id: customerAddresses.id })
      .from(customerAddresses)
      .where(
        and(
          eq(customerAddresses.customerId, input.customerId),
          eq(customerAddresses.active, true),
          sql`lower(regexp_replace(trim(${customerAddresses.writtenAddress}), '\\s+', ' ', 'g')) = lower(${input.writtenAddress})`,
        ),
      )
      .limit(1);
    if (same) return same.id;

    let zoneId: string | null = null;
    if (input.zoneId) {
      // La zona tiene que ser de la ciudad del pedido: no se puede colar una de otra.
      const [zone] = await transaction
        .select({ id: geographicZones.id, operatingSiteId: geographicZones.operatingSiteId })
        .from(geographicZones)
        .where(and(eq(geographicZones.id, input.zoneId), eq(geographicZones.active, true)))
        .limit(1);
      if (!zone || (input.operatingSiteId && zone.operatingSiteId !== input.operatingSiteId))
        throw new OperationsConflictError('La zona elegida no es de la ciudad del pedido');
      zoneId = zone.id;
    } else if (input.operatingSiteId) {
      const zones = await transaction
        .select({ displayName: geographicZones.displayName, id: geographicZones.id })
        .from(geographicZones)
        .where(
          and(
            eq(geographicZones.operatingSiteId, input.operatingSiteId),
            eq(geographicZones.active, true),
          ),
        );
      // Sin elegir zona, con varias en la ciudad: la que nombre la dirección. Si no, la dirección
      // quedaba sólo en el pedido y la ficha del cliente no se enteraba (2026-11-09).
      zoneId =
        zones.length === 1
          ? (zones[0]?.id ?? null)
          : (zoneNamedInAddress(zones, input.writtenAddress, input.line2) ?? null);
    }
    if (!zoneId) return undefined;

    const [anyActive] = await transaction
      .select({ id: customerAddresses.id })
      .from(customerAddresses)
      .where(
        and(eq(customerAddresses.customerId, input.customerId), eq(customerAddresses.active, true)),
      )
      .limit(1);
    const [created] = await transaction
      .insert(customerAddresses)
      .values({
        customerId: input.customerId,
        geocodingStatus: 'NEEDS_LOCATION',
        geographicZoneId: zoneId,
        label: anyActive ? 'Pedido' : 'Casa',
        locationUrl: input.locationUrl,
        // El primero del cliente es su principal; los siguientes, no.
        primary: !anyActive,
        source: 'order',
        unit: input.line2,
        writtenAddress: input.writtenAddress,
      })
      .returning({ id: customerAddresses.id });
    return created?.id;
  }

  private async soleActiveZone(operatingSiteId: string): Promise<string | null> {
    const zones = await this.database
      .select({ id: geographicZones.id })
      .from(geographicZones)
      .where(
        and(eq(geographicZones.operatingSiteId, operatingSiteId), eq(geographicZones.active, true)),
      )
      .limit(2);
    return zones.length === 1 ? (zones[0]?.id ?? null) : null;
  }

  /**
   * Los pedidos de un día que no entran en una hoja de ruta por no tener ubicación, con lo
   * necesario para reconocerlos y ubicarlos. Los que ya están en una ruta no cuentan.
   */
  public async unlocatedOrders(operatingSiteId: string, deliveryDate: string) {
    const alreadyRouted = this.database
      .select({ orderId: deliveryStops.orderId })
      .from(deliveryStops)
      .innerJoin(deliveryRoutes, eq(deliveryRoutes.id, deliveryStops.routeId))
      .where(inArray(deliveryRoutes.status, ['draft', 'published']));
    const rows = await this.database
      .select({
        address: orders.deliveryAddressSnapshot,
        customerName: customers.displayName,
        hasAddress: sql<boolean>`${orders.deliveryAddressId} is not null`,
        id: orders.id,
        publicNumber: orders.publicNumber,
        status: orders.status,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
      .where(
        and(
          eq(orders.operatingSiteId, operatingSiteId),
          eq(orders.deliveryDate, deliveryDate),
          inArray(orders.status, ['CONFIRMED', 'READY']),
          notInArray(orders.id, alreadyRouted),
          or(isNull(customerAddresses.latitude), isNull(customerAddresses.longitude)),
        ),
      )
      .orderBy(asc(orders.publicNumber));
    return rows;
  }
  private async loadAddressGeocodingRequest(
    customerId: string,
    addressId: string,
    requestId: string,
  ) {
    const [request] = await this.database
      .select({
        createdAt: geocodingRequests.createdAt,
        errorCode: geocodingRequests.errorCode,
        id: geocodingRequests.id,
        providerKey: geocodingRequests.providerKey,
        selectedCandidateId: geocodingRequests.selectedCandidateId,
        status: geocodingRequests.status,
        updatedAt: geocodingRequests.updatedAt,
      })
      .from(geocodingRequests)
      .innerJoin(customerAddresses, eq(customerAddresses.id, geocodingRequests.addressId))
      .where(
        and(
          eq(geocodingRequests.id, requestId),
          eq(geocodingRequests.addressId, addressId),
          eq(customerAddresses.customerId, customerId),
        ),
      )
      .limit(1);
    if (!request) throw new OperationsNotFoundError('No se encontró la búsqueda de ubicación');
    const candidates = await this.database
      .select({
        city: geocodingCandidates.city,
        confidence: geocodingCandidates.confidence,
        formattedAddress: geocodingCandidates.formattedAddress,
        id: geocodingCandidates.id,
        latitude: geocodingCandidates.latitude,
        locationUrl: geocodingCandidates.locationUrl,
        longitude: geocodingCandidates.longitude,
        sector: geocodingCandidates.sector,
      })
      .from(geocodingCandidates)
      .where(eq(geocodingCandidates.requestId, requestId))
      .orderBy(desc(geocodingCandidates.confidence), asc(geocodingCandidates.id));
    return {
      ...request,
      candidates: candidates.map((candidate) => ({
        ...candidate,
        confidence: Number(candidate.confidence),
        latitude: Number(candidate.latitude),
        longitude: Number(candidate.longitude),
      })),
    };
  }

  private async requireCustomer(transaction: DatabaseTransaction, customerId: string) {
    const [customer] = await transaction
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1);
    if (!customer) throw new OperationsNotFoundError('No se encontró el cliente');
    return customer;
  }

  private async clearPrimaryAddress(transaction: DatabaseTransaction, customerId: string) {
    await transaction
      .update(customerAddresses)
      .set({ primary: false, updatedAt: new Date() })
      .where(
        and(eq(customerAddresses.customerId, customerId), eq(customerAddresses.primary, true)),
      );
  }

  private async auditCustomerMutation(
    transaction: DatabaseTransaction,
    customerId: string,
    action: string,
    context: OperationsContext,
    details: {
      after?: JsonValue;
      before?: JsonValue;
      metadata?: Record<string, JsonValue>;
    } = {},
  ) {
    const audit = new AuditService(new PostgresAuditSink(transaction));
    await audit.record({
      action,
      actor: auditActor(context),
      ...details,
      correlationId: context.correlationId,
      entityId: customerId,
      entityType: 'customer',
      requestId: context.requestId,
      source: context.source,
    });
    await appendDomainEvent(transaction, {
      aggregateId: customerId,
      aggregateType: 'customer',
      correlationId: context.correlationId,
      name: 'CUSTOMER_UPDATED',
      payload: { customerId },
    });
  }

  public async listMenus(onlyPublished = false) {
    const menuRows = await this.database
      .select({
        closeAt: salesCycles.closeAt,
        cycleAlias: salesCycles.alias,
        cycleId: salesCycles.id,
        cycleStatus: salesCycles.status,
        id: weeklyMenus.id,
        openAt: salesCycles.openAt,
        operatingSiteId: weeklyMenus.operatingSiteId,
        operatingSiteName: operatingSites.displayName,
        partialKitchenCutoffAt: salesCycles.partialKitchenCutoffAt,
        publishedAt: weeklyMenus.publishedAt,
        sourceMenuId: weeklyMenus.sourceMenuId,
        revision: weeklyMenus.revision,
        status: weeklyMenus.status,
      })
      .from(weeklyMenus)
      .innerJoin(salesCycles, eq(salesCycles.id, weeklyMenus.salesCycleId))
      .leftJoin(operatingSites, eq(operatingSites.id, weeklyMenus.operatingSiteId))
      .where(onlyPublished ? eq(weeklyMenus.status, 'PUBLISHED') : undefined)
      // Si hay dos semanas publicadas que se pisan, la publicada más recientemente va primero: es
      // la que se quiso poner (2026-10-28). Antes el empate lo decidía el orden de la base.
      .orderBy(
        desc(salesCycles.openAt),
        sql`${weeklyMenus.publishedAt} desc nulls last`,
        desc(weeklyMenus.createdAt),
      );

    if (menuRows.length === 0) return [];
    const offeringRows = await this.database
      .select({
        composable: sql<boolean>`${productFamilies.kind} = 'COMPOSABLE'`,
        description: weeklyMenuOfferings.description,
        familyAbbreviation: productFamilies.abbreviation,
        familyName: productFamilies.displayName,
        id: weeklyMenuOfferings.id,
        mealsPerUnit: productVariants.mealsPerUnit,
        menuId: weeklyMenuOfferings.weeklyMenuId,
        overrideCurrency: weeklyMenuOfferings.currency,
        overridePriceMinor: weeklyMenuOfferings.unitPriceMinor,
        sizeCurrency: weeklyMenuPrices.currency,
        sizeName: productSizes.displayName,
        sizePriceMinor: weeklyMenuPrices.unitPriceMinor,
        variantName: productVariants.displayName,
      })
      .from(weeklyMenuOfferings)
      .innerJoin(productVariants, eq(productVariants.id, weeklyMenuOfferings.productVariantId))
      .innerJoin(productFamilies, eq(productFamilies.id, productVariants.productFamilyId))
      .innerJoin(productSizes, eq(productSizes.id, productVariants.productSizeId))
      .leftJoin(
        weeklyMenuPrices,
        and(
          eq(weeklyMenuPrices.weeklyMenuId, weeklyMenuOfferings.weeklyMenuId),
          eq(weeklyMenuPrices.productSizeId, productVariants.productSizeId),
        ),
      )
      .where(
        and(
          inArray(
            weeklyMenuOfferings.weeklyMenuId,
            menuRows.map(({ id }) => id),
          ),
          eq(weeklyMenuOfferings.active, true),
        ),
      )
      .orderBy(asc(productFamilies.displayName), asc(productSizes.sortOrder))
      // La jerarquía de productos (PRODUCT_ORDER.md): Keto 400, Keto 250, Antiage, Real…
      .then((rows) => rows.sort(compareProducts));
    const itemRows =
      offeringRows.length === 0
        ? []
        : await this.database
            .select({
              dishName: weeklyMenuItems.dishName,
              offeringId: weeklyMenuItems.offeringId,
              slot: weeklyMenuItems.slot,
            })
            .from(weeklyMenuItems)
            .where(
              inArray(
                weeklyMenuItems.offeringId,
                offeringRows.map(({ id }) => id),
              ),
            )
            .orderBy(asc(weeklyMenuItems.slot));

    /*
     * El máximo de platos del Intuitivo de cada ciudad, en una consulta y no una por menú.
     *
     * Viaja con el menú porque los dos formularios que arman un Intuitivo ya lo cargan: sin esto
     * el selector dejaría elegir de más para que el servidor lo rechace al guardar.
     */
    const ajustes = await this.database
      .select({
        extraDishMinor: menuCatalogSettings.intuitivoExtraDishMinor,
        factorBasisPoints: menuCatalogSettings.intuitivoPricingFactorBp,
        maxDishes: menuCatalogSettings.intuitivoMaxDishes,
        mode: menuCatalogSettings.intuitivoPricingMode,
        operatingSiteId: menuCatalogSettings.operatingSiteId,
        roundingMinor: menuCatalogSettings.intuitivoRoundingMinor,
        updatedAt: menuCatalogSettings.updatedAt,
      })
      .from(menuCatalogSettings)
      .orderBy(desc(menuCatalogSettings.updatedAt));
    const reglaBySite = new Map<string, (typeof ajustes)[number]>();
    for (const ajuste of ajustes) {
      if (ajuste.operatingSiteId && !reglaBySite.has(ajuste.operatingSiteId)) {
        reglaBySite.set(ajuste.operatingSiteId, ajuste);
      }
    }

    /*
     * Fechas por ciudad (2026-11-16): el menú de una ciudad lleva las suyas en `cycle`, que es lo
     * que usan la venta y el formulario; las de la semana van aparte en `cycle.week`. El de la
     * semana general dice qué ciudades tienen fechas propias.
     */
    const siteDates = await this.allSiteDates();
    const citiesWithOwnDates = new Map<string, string[]>();
    // Las ciudades que ya cerraron cada semana (2026-12-17).
    const closedSites = new Map<string, { id: string; name: string }[]>();
    for (const row of siteDates.values()) {
      if (row.closedAt)
        closedSites.set(row.cycleId, [
          ...(closedSites.get(row.cycleId) ?? []),
          { id: row.operatingSiteId, name: row.operatingSiteName },
        ]);
      const menu = menuRows.find((candidate) => candidate.cycleId === row.cycleId);
      if (!menu) continue;
      const { ownDates } = withSiteDates(menu, row);
      if (ownDates.length === 0) continue;
      citiesWithOwnDates.set(row.cycleId, [
        ...(citiesWithOwnDates.get(row.cycleId) ?? []),
        row.operatingSiteName,
      ]);
    }

    return menuRows.map((menu) => {
      const week: CycleDates = {
        closeAt: menu.closeAt,
        openAt: menu.openAt,
        partialKitchenCutoffAt: menu.partialKitchenCutoffAt,
      };
      const { dates, ownDates } = withSiteDates(
        week,
        menu.operatingSiteId
          ? siteDates.get(siteDatesKey(menu.cycleId, menu.operatingSiteId))
          : undefined,
      );
      return {
        cycle: {
          alias: menu.cycleAlias,
          ...dates,
          id: menu.cycleId,
          ownDates: [...ownDates],
          sitesWithOwnDates:
            menu.operatingSiteId === null
              ? [...(citiesWithOwnDates.get(menu.cycleId) ?? [])].sort()
              : [],
          closedSites: [...(closedSites.get(menu.cycleId) ?? [])].sort((a, b) =>
            a.name.localeCompare(b.name),
          ),
          // El de la ciudad de este menú: cerrado si cerró ella, aunque otras sigan abiertas.
          status: closedSites.get(menu.cycleId)?.some((site) => site.id === menu.operatingSiteId)
            ? 'CLOSED'
            : menu.cycleStatus,
          week,
          weekStatus: menu.cycleStatus,
        },
        id: menu.id,
        // Sin fila de ajustes vale el mismo valor que la tabla, para que una ciudad sin configurar
        // se comporte igual que una configurada con los valores de fábrica.
        intuitivoMaxDishes:
          (menu.operatingSiteId ? reglaBySite.get(menu.operatingSiteId)?.maxDishes : null) ?? 15,
        intuitivoPricing: {
          extraDishMinor:
            (menu.operatingSiteId ? reglaBySite.get(menu.operatingSiteId)?.extraDishMinor : null) ??
            0,
          factorBasisPoints:
            (menu.operatingSiteId
              ? reglaBySite.get(menu.operatingSiteId)?.factorBasisPoints
              : null) ?? 10_000,
          mode:
            (menu.operatingSiteId ? reglaBySite.get(menu.operatingSiteId)?.mode : null) ??
            'proporcional',
          roundingMinor:
            (menu.operatingSiteId ? reglaBySite.get(menu.operatingSiteId)?.roundingMinor : null) ??
            50_000,
        },
        offerings: offeringRows
          .filter((offering) => offering.menuId === menu.id)
          .map(
            ({
              overrideCurrency,
              overridePriceMinor,
              sizeCurrency,
              sizePriceMinor,
              ...offering
            }) => ({
              ...offering,
              currency: (overridePriceMinor === null ? sizeCurrency : overrideCurrency) ?? 'ARS',
              dishes: itemRows
                .filter((item) => item.offeringId === offering.id)
                .map((item) => item.dishName),
              // The published price an operator sees is the resolved one, not the raw override.
              priceOverridden: overridePriceMinor !== null,
              unitPriceMinor: overridePriceMinor ?? sizePriceMinor ?? 0,
            }),
          ),
        operatingSiteId: menu.operatingSiteId,
        operatingSiteName: menu.operatingSiteName,
        publishedAt: menu.publishedAt,
        revision: menu.revision,
        sourceMenuId: menu.sourceMenuId,
        status: menu.status,
      };
    });
  }

  /**
   * The published menu an operation sells this week. Selection, not composition: an operation with
   * its own published revision uses that concrete row, and one without falls back to the global
   * master. Nothing merges global and regional field by field (ADR-028).
   */
  public async currentPublishedMenu(operatingSiteId?: string | null) {
    const menus = await this.listMenus(true);
    const now = Date.now();
    const isOpen = (dates: { closeAt: Date; openAt: Date }) =>
      dates.openAt.getTime() <= now && dates.closeAt.getTime() >= now;

    if (operatingSiteId) {
      // La de la ciudad, con sus fechas (que pueden no ser las de la semana).
      const regional = menus.find(
        (menu) => menu.operatingSiteId === operatingSiteId && isOpen(menu.cycle),
      );
      if (regional) return regional;
      // Sin menú propio vende la semana general, pero con las fechas de la ciudad si tiene.
      const siteDates = await this.allSiteDates();
      for (const menu of menus) {
        if (menu.operatingSiteId !== null) continue;
        const { dates, ownDates } = withSiteDates(
          menu.cycle.week,
          siteDates.get(siteDatesKey(menu.cycle.id, operatingSiteId)),
        );
        if (isOpen(dates)) return { ...menu, cycle: { ...menu.cycle, ...dates, ownDates } };
      }
      return null;
    }
    return menus.find((menu) => menu.operatingSiteId === null && isOpen(menu.cycle)) ?? null;
  }

  /**
   * Los menús publicados de una ciudad, cada uno con las fechas que valen para ella.
   *
   * El de la ciudad si lo tiene para esa semana; si no, el general con las fechas de la ciudad.
   * Es la misma regla que `currentPublishedMenu`, pero para todas las semanas: sirve para saber
   * cuál viene y cuál cerró cuando no hay ninguno abierto.
   */
  private async publishedMenusForSite(operatingSiteId: string) {
    const menus = await this.listMenus(true);
    const siteDates = await this.allSiteDates();
    const regional = menus.filter((menu) => menu.operatingSiteId === operatingSiteId);
    const cyclesWithRegional = new Set(regional.map((menu) => menu.cycle.id));
    const general = menus
      .filter((menu) => menu.operatingSiteId === null && !cyclesWithRegional.has(menu.cycle.id))
      .map((menu) => {
        const { dates, ownDates } = withSiteDates(
          menu.cycle.week,
          siteDates.get(siteDatesKey(menu.cycle.id, operatingSiteId)),
        );
        return { ...menu, cycle: { ...menu.cycle, ...dates, ownDates } };
      });
    return [...regional, ...general];
  }

  /**
   * El menú en el que entra un pedido que llega ahora (2026-12-14).
   *
   * El abierto; si la ciudad está entre un período y otro, el próximo ya publicado. Antes, en ese
   * hueco, no había menú: Valle cerró DIC 2 el sábado y DIC 3 abrió el lunes, y en el medio Nuevo
   * pedido no tenía variedades y los correos no se podían importar. Un pedido que llega con el
   * período cerrado es del siguiente.
   */
  public async menuForOrders(operatingSiteId: string | null) {
    const current = await this.currentPublishedMenu(operatingSiteId);
    if (current || !operatingSiteId) return current;
    return (await this.periodGap(operatingSiteId)).next;
  }

  /** Entre qué períodos está una ciudad que no tiene ninguno abierto: el último y el próximo. */
  public async periodGap(operatingSiteId: string) {
    const menus = await this.publishedMenusForSite(operatingSiteId);
    const now = Date.now();
    const next =
      menus
        .filter((menu) => menu.cycle.openAt.getTime() > now)
        .sort((a, b) => a.cycle.openAt.getTime() - b.cycle.openAt.getTime())[0] ?? null;
    const last =
      menus
        .filter((menu) => menu.cycle.closeAt.getTime() < now)
        .sort((a, b) => b.cycle.closeAt.getTime() - a.cycle.closeAt.getTime())[0] ?? null;
    return { last, next };
  }

  /**
   * Lo que se le dice a quien carga un pedido cuando la ciudad no tiene período abierto: a cuál va,
   * o que no hay a cuál y por qué. `null` si hay uno abierto.
   */
  public async periodNotice(operatingSiteId: string | null): Promise<string | null> {
    if (!operatingSiteId || (await this.currentPublishedMenu(operatingSiteId))) return null;
    const { last, next } = await this.periodGap(operatingSiteId);
    const [site] = await this.database
      .select({ name: operatingSites.displayName })
      .from(operatingSites)
      .where(eq(operatingSites.id, operatingSiteId))
      .limit(1);
    const city = site?.name ?? 'Esta ciudad';
    const day = (date: Date) =>
      date.toLocaleString('es-AR', {
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        month: 'numeric',
        timeZone: 'America/Argentina/Buenos_Aires',
        weekday: 'short',
      });
    const closed = last ? `${last.cycle.alias} cerró el ${day(last.cycle.closeAt)}` : null;
    if (next)
      return `${city} no tiene período abierto${closed ? ` (${closed})` : ''}: el pedido va a ${next.cycle.alias}, que abre el ${day(next.cycle.openAt)}.`;
    return `${city} no tiene período abierto${closed ? `: ${closed}` : ''} y el próximo todavía no se publicó. Publicá el menú del próximo período, o dejá el correo pendiente hasta entonces.`;
  }

  // Shared by createMenu (a brand-new menu row) and updateMenu (an existing one, offerings/prices
  // wiped and rewritten wholesale — same "resubmit everything" pattern used elsewhere this session
  // for label settings and survey questions, since a partial-field update of a nested list invites
  // more bugs than it saves). `offerings` must already carry the Intuitivo name coercion.
  /**
   * Escribe precios y ofertas de una semana, sin borrar lo que ya estaba.
   *
   * Hace upsert contra los índices únicos (menú, tamaño) y (menú, variante), así que una oferta que
   * sigue existiendo conserva su `id`. Eso es lo que importa: `order_items.offeringId` apunta ahí
   * con `on delete set null`, y borrar para recrear dejaba sin vínculo a todos los pedidos ya
   * cargados de esa semana.
   *
   * Devuelve lo que quedó vigente para que quien actualiza pueda borrar sólo lo que el operador
   * efectivamente sacó del menú.
   */
  private async writeMenuPricesAndOfferings(
    transaction: DatabaseTransaction,
    menuId: string,
    offerings: MenuInput['offerings'],
    prices: MenuInput['prices'],
    // Una edición sobre una revisión regional es, por definición, una personalización: así una
    // distribución posterior en modo "actualizar lo no personalizado" no la pisa (ADR-028).
    markCustomized = false,
  ): Promise<{ offeringIds: string[]; sizeIds: string[] }> {
    const writtenOfferingIds: string[] = [];
    const writtenSizeIds: string[] = [];
    // Sizes and their prices are established first: an offering only names the size it belongs to.
    const sizeIdsByName = new Map<string, string>();
    for (const [index, price] of prices.entries()) {
      const sizeCode = catalogCode(price.sizeName);
      const [size] = await transaction
        .insert(productSizes)
        .values({
          code: sizeCode,
          displayName: price.sizeName,
          mealsPerUnit: price.mealsPerUnit,
          sortOrder: index,
        })
        .onConflictDoUpdate({
          set: {
            displayName: price.sizeName,
            mealsPerUnit: price.mealsPerUnit,
            updatedAt: new Date(),
          },
          target: productSizes.code,
        })
        .returning({ id: productSizes.id });
      if (!size) throw new Error('Product size upsert did not return a row');
      sizeIdsByName.set(price.sizeName, size.id);
      writtenSizeIds.push(size.id);

      await transaction
        .insert(weeklyMenuPrices)
        .values({
          currency: price.currency.toUpperCase(),
          productSizeId: size.id,
          unitPriceMinor: price.unitPriceMinor,
          weeklyMenuId: menuId,
        })
        .onConflictDoUpdate({
          set: {
            currency: price.currency.toUpperCase(),
            unitPriceMinor: price.unitPriceMinor,
            ...(markCustomized ? { customized: true } : {}),
          },
          target: [weeklyMenuPrices.weeklyMenuId, weeklyMenuPrices.productSizeId],
        });
    }

    for (const offering of offerings) {
      const sizeId = sizeIdsByName.get(offering.sizeName);
      if (!sizeId)
        throw new OperationsConflictError(
          `El tamaño "${offering.sizeName}" no tiene precio definido para esta semana`,
        );

      const familyCode = catalogCode(offering.familyName);
      /*
       * El nombre se guarda con la caja corregida cuando viene enteramente en mayúsculas. El código
       * ya era insensible a la caja, así que "MENÚ REAL" y "Menú Real" siempre fueron la misma
       * familia; lo que cambiaba era el nombre para mostrar, y con él el snapshot que queda en cada
       * ítem vendido — que es lo que partió "Demanda por variedad" en dos porciones.
       */
      const familyName = normalizeMenuName(offering.familyName);
      const abbreviation = offering.familyAbbreviation?.trim().toLocaleUpperCase('es-AR') || null;
      const [family] = await transaction
        .insert(productFamilies)
        .values({
          ...(abbreviation ? { abbreviation } : {}),
          code: familyCode,
          displayName: familyName,
          kind: offering.composable ? 'COMPOSABLE' : 'FIXED',
        })
        .onConflictDoUpdate({
          set: {
            // Vacía en el formulario no borra la que ya estaba: la de la semana pasada sirve.
            ...(abbreviation ? { abbreviation } : {}),
            displayName: familyName,
            kind: offering.composable ? 'COMPOSABLE' : 'FIXED',
            updatedAt: new Date(),
          },
          target: productFamilies.code,
        })
        .returning({ id: productFamilies.id });
      if (!family) throw new Error('Product family upsert did not return a row');

      const mealsPerUnit =
        prices.find((price) => price.sizeName === offering.sizeName)?.mealsPerUnit ?? 5;
      const variantCode = catalogCode(offering.sizeName);
      const [variant] = await transaction
        .insert(productVariants)
        .values({
          code: variantCode,
          displayName: offering.sizeName,
          mealsPerUnit,
          productFamilyId: family.id,
          productSizeId: sizeId,
        })
        .onConflictDoUpdate({
          set: {
            displayName: offering.sizeName,
            mealsPerUnit,
            productSizeId: sizeId,
            updatedAt: new Date(),
          },
          target: [productVariants.productFamilyId, productVariants.code],
        })
        .returning({ id: productVariants.id });
      if (!variant) throw new Error('Product variant upsert did not return a row');

      // Sin `overridePriceMinor` el precio vuelve a null a propósito: null significa "usá el precio
      // del tamaño", así que sacar el override tiene que borrarlo y no dejar el anterior colgado.
      const overridePrice = offering.overridePriceMinor ?? null;
      const [writtenOffering] = await transaction
        .insert(weeklyMenuOfferings)
        .values({
          description: offering.description ?? null,
          productVariantId: variant.id,
          unitPriceMinor: overridePrice,
          weeklyMenuId: menuId,
        })
        .onConflictDoUpdate({
          set: {
            active: true,
            description: offering.description ?? null,
            unitPriceMinor: overridePrice,
            ...(markCustomized ? { customized: true } : {}),
          },
          target: [weeklyMenuOfferings.weeklyMenuId, weeklyMenuOfferings.productVariantId],
        })
        .returning({ id: weeklyMenuOfferings.id });
      if (!writtenOffering) throw new Error('Menu offering upsert did not return a row');
      writtenOfferingIds.push(writtenOffering.id);

      // Los platos sí se reescriben enteros: los pedidos guardan el nombre elegido en
      // `order_item_selections.dishNameSnapshot` y nunca apuntan a esta tabla por id, así que acá
      // no hay vínculo que romper.
      await transaction
        .delete(weeklyMenuItems)
        .where(eq(weeklyMenuItems.offeringId, writtenOffering.id));

      // A composable offering submits no dishes of its own (its universe is every dish
      // published this week for the same size), so there's nothing to insert for it.
      if (offering.dishes.length > 0) {
        await transaction.insert(weeklyMenuItems).values(
          offering.dishes.map((dishName, index) => ({
            dishName,
            offeringId: writtenOffering.id,
            slot: index + 1,
          })),
        );
      }
    }

    return { offeringIds: writtenOfferingIds, sizeIds: writtenSizeIds };
  }

  // The Intuitivo-name coercion is identical in both callers, so it lives once here rather than
  // duplicated between createMenu and updateMenu.
  private coerceComposableNames(offerings: MenuInput['offerings']): MenuInput['offerings'] {
    return offerings.map((offering) =>
      offering.composable ? { ...offering, familyName: 'Intuitivo' } : offering,
    );
  }

  public async createMenu(input: MenuInput, context: OperationsContext) {
    return this.database
      .transaction(async (transaction) => {
        // Whether Intuitivo can be offered is decided per operating site at distribution time
        // (see distributeMenu), not here — the master menu is global and never belongs to one
        // operation (WEEKLY_MENU_AND_PRODUCTION.md), so there is no single site to check yet.
        // The composable offering's identity is the system's to set, not the operator's to type —
        // "Ningún branch del motor identifica la variedad componible por su nombre" already holds
        // for the engine (it matches by product_families.kind), but the display name still reached
        // the catalog verbatim from whatever the weekly form typed. Coercing it here keeps every
        // week's composable family under the one name customers and staff both expect.
        const offerings = this.coerceComposableNames(input.offerings);

        const [cycle] = await transaction
          .insert(salesCycles)
          .values({
            alias: input.alias,
            closeAt: new Date(input.closeAt),
            openAt: new Date(input.openAt),
            partialKitchenCutoffAt: new Date(input.partialKitchenCutoffAt),
            status: 'DRAFT',
          })
          .returning({ id: salesCycles.id });
        if (!cycle) throw new Error('Sales cycle creation did not return a row');

        const [menu] = await transaction
          .insert(weeklyMenus)
          .values({ salesCycleId: cycle.id })
          .returning({ id: weeklyMenus.id });
        if (!menu) throw new Error('Menu creation did not return a row');

        await this.writeMenuPricesAndOfferings(transaction, menu.id, offerings, input.prices);

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'weekly_menu.created',
          actor: auditActor(context),
          after: { revision: 1, status: 'DRAFT' },
          correlationId: context.correlationId,
          entityId: menu.id,
          entityType: 'weekly_menu',
          metadata: { salesCycleId: cycle.id },
          requestId: context.requestId,
          source: context.source,
        });

        return menu.id;
      })
      .then(async (menuId) => {
        const menu = (await this.listMenus()).find(({ id }) => id === menuId);
        if (!menu) throw new Error('Created menu could not be reloaded');
        return menu;
      })
      .catch(translateDatabaseConflict);
  }

  /**
   * Cambiar las fechas de la semana no puede dejar a una ciudad con las suyas desordenadas: un
   * parcial propio que quede después del nuevo cierre de la semana, por ejemplo.
   */
  private async checkSiteDatesStillInOrder(
    transaction: DatabaseTransaction,
    cycleId: string,
    week: CycleDates,
  ) {
    for (const row of (await this.allSiteDates(transaction)).values()) {
      if (row.cycleId !== cycleId) continue;
      const { dates } = withSiteDates(week, row);
      if (
        dates.openAt < dates.partialKitchenCutoffAt &&
        dates.partialKitchenCutoffAt < dates.closeAt
      )
        continue;
      throw new OperationsConflictError(
        `Con estas fechas, las de ${row.operatingSiteName} quedarían fuera de orden (apertura, parcial de cocina y cierre). Corregí primero las fechas propias de ${row.operatingSiteName}.`,
      );
    }
  }

  /**
   * "Los menús se deben poder modificar. Pueden haber errores de carga."
   *
   * Se actualiza sólo este menú (maestro o regional; editar una revisión regional nunca toca a su
   * maestra ni a sus hermanas). Lo que sigue vigente se actualiza en su lugar y conserva su `id`;
   * se borra únicamente lo que el operador sacó del menú.
   *
   * Antes esto borraba y recreaba todo. `order_items.offeringId` apunta a la oferta con
   * `on delete set null`, así que volver a guardar una semana ya publicada dejaba sin vínculo a
   * todos sus pedidos —231 al momento de encontrarlo—. Las listas seguían viéndose bien porque cada
   * ítem guarda su snapshot de nombre y precio, pero cualquier lógica que dependa de `offeringId`
   * se quedaba sin base, en silencio.
   */
  public async updateMenu(menuId: string, input: MenuInput, context: OperationsContext) {
    return this.database
      .transaction(async (transaction) => {
        const [existing] = await transaction
          .select({
            alias: salesCycles.alias,
            closeAt: salesCycles.closeAt,
            openAt: salesCycles.openAt,
            operatingSiteId: weeklyMenus.operatingSiteId,
            partialKitchenCutoffAt: salesCycles.partialKitchenCutoffAt,
            salesCycleId: weeklyMenus.salesCycleId,
          })
          .from(weeklyMenus)
          .innerJoin(salesCycles, eq(salesCycles.id, weeklyMenus.salesCycleId))
          .where(eq(weeklyMenus.id, menuId))
          .limit(1);
        if (!existing) throw new OperationsNotFoundError('No se encontró el menú semanal');

        /*
         * El nombre de la semana es uno solo y lo comparten todas las localidades: desde una
         * ciudad no se cambia, y si viene distinto se avisa, porque descartarlo en silencio es la
         * otra forma de mentir sobre lo que se guardó.
         *
         * Las fechas sí (2026-11-16): las de la semana valen para todas las ciudades, y una ciudad
         * puede tener las suyas. Lo que se guarda desde una ciudad queda como fecha propia de esa
         * ciudad; la fecha que vuelve a coincidir con la de la semana deja de ser propia.
         */
        const requested: CycleDates = {
          closeAt: new Date(input.closeAt),
          openAt: new Date(input.openAt),
          partialKitchenCutoffAt: new Date(input.partialKitchenCutoffAt),
        };
        const datesChanged = CYCLE_DATE_FIELDS.some(
          (field) => existing[field].getTime() !== requested[field].getTime(),
        );

        if (existing.operatingSiteId === null) {
          if (existing.alias !== input.alias || datesChanged) {
            await this.checkSiteDatesStillInOrder(transaction, existing.salesCycleId, requested);
            await transaction
              .update(salesCycles)
              .set({ alias: input.alias, ...requested })
              .where(eq(salesCycles.id, existing.salesCycleId));
          }
        } else {
          if (existing.alias !== input.alias) {
            throw new OperationsConflictError(
              'El nombre de la semana es el mismo para todas las localidades: se cambia en la semana general, no acá.',
            );
          }
          const own: OwnCycleDates = {
            closeAt: null,
            openAt: null,
            partialKitchenCutoffAt: null,
          };
          for (const field of CYCLE_DATE_FIELDS) {
            own[field] =
              existing[field].getTime() === requested[field].getTime() ? null : requested[field];
          }
          if (CYCLE_DATE_FIELDS.every((field) => own[field] === null)) {
            await transaction.delete(salesCycleSiteDates).where(
              and(
                eq(salesCycleSiteDates.salesCycleId, existing.salesCycleId),
                eq(salesCycleSiteDates.operatingSiteId, existing.operatingSiteId),
                // Una ciudad ya cerrada conserva su fila: sólo se le van las fechas propias.
                isNull(salesCycleSiteDates.closedAt),
              ),
            );
            await transaction
              .update(salesCycleSiteDates)
              .set({ ...own, updatedAt: new Date() })
              .where(
                and(
                  eq(salesCycleSiteDates.salesCycleId, existing.salesCycleId),
                  eq(salesCycleSiteDates.operatingSiteId, existing.operatingSiteId),
                ),
              );
          } else {
            await transaction
              .insert(salesCycleSiteDates)
              .values({
                ...own,
                operatingSiteId: existing.operatingSiteId,
                salesCycleId: existing.salesCycleId,
                updatedByUserId: context.actorUserId ?? null,
              })
              .onConflictDoUpdate({
                set: {
                  ...own,
                  updatedAt: new Date(),
                  updatedByUserId: context.actorUserId ?? null,
                },
                target: [salesCycleSiteDates.salesCycleId, salesCycleSiteDates.operatingSiteId],
              });
          }
        }

        const offerings = this.coerceComposableNames(input.offerings);
        const written = await this.writeMenuPricesAndOfferings(
          transaction,
          menuId,
          offerings,
          input.prices,
          existing.operatingSiteId !== null,
        );

        // Lo que el operador sacó del menú. Con la lista vacía se va todo, que es lo que pidió.
        await transaction
          .delete(weeklyMenuOfferings)
          .where(
            written.offeringIds.length > 0
              ? and(
                  eq(weeklyMenuOfferings.weeklyMenuId, menuId),
                  notInArray(weeklyMenuOfferings.id, written.offeringIds),
                )
              : eq(weeklyMenuOfferings.weeklyMenuId, menuId),
          );
        await transaction
          .delete(weeklyMenuPrices)
          .where(
            written.sizeIds.length > 0
              ? and(
                  eq(weeklyMenuPrices.weeklyMenuId, menuId),
                  notInArray(weeklyMenuPrices.productSizeId, written.sizeIds),
                )
              : eq(weeklyMenuPrices.weeklyMenuId, menuId),
          );

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'weekly_menu.updated',
          actor: auditActor(context),
          after: { offeringCount: offerings.length },
          correlationId: context.correlationId,
          entityId: menuId,
          entityType: 'weekly_menu',
          requestId: context.requestId,
          source: context.source,
        });

        return menuId;
      })
      .then(async (updatedMenuId) => {
        await this.refreshRegionalRevisions(updatedMenuId, context);
        const menu = (await this.listMenus()).find(({ id }) => id === updatedMenuId);
        if (!menu) throw new Error('Updated menu could not be reloaded');
        return menu;
      })
      .catch(translateDatabaseConflict);
  }

  /**
   * Después de guardar la semana general, sus ciudades se actualizan solas (2026-10-28).
   *
   * Publicar copia la semana a cada ciudad, y la venta usa la copia de la ciudad. Corregir la
   * general no tocaba las copias: se seguía vendiendo la carga con el error. Ahora se refrescan
   * las copias que ya existen, en el modo que no pisa lo que una ciudad personalizó a mano. Las
   * ciudades sin copia no se crean acá: eso lo hace publicar.
   */
  private async refreshRegionalRevisions(menuId: string, context: OperationsContext) {
    const [menu] = await this.database
      .select({
        operatingSiteId: weeklyMenus.operatingSiteId,
        salesCycleId: weeklyMenus.salesCycleId,
      })
      .from(weeklyMenus)
      .where(eq(weeklyMenus.id, menuId))
      .limit(1);
    if (!menu || menu.operatingSiteId !== null) return;
    const regional = await this.database
      .select({ operatingSiteId: weeklyMenus.operatingSiteId })
      .from(weeklyMenus)
      .innerJoin(operatingSites, eq(operatingSites.id, weeklyMenus.operatingSiteId))
      .where(
        and(
          eq(weeklyMenus.salesCycleId, menu.salesCycleId),
          isNotNull(weeklyMenus.operatingSiteId),
          eq(operatingSites.active, true),
        ),
      );
    const operatingSiteIds = regional
      .map((row) => row.operatingSiteId)
      .filter((id): id is string => id !== null);
    if (operatingSiteIds.length === 0) return;
    await this.distributeMenu(menuId, { mode: 'UPDATE_UNCUSTOMIZED', operatingSiteIds }, context);
  }

  // "Precios por ubicación": editing just the price for a size on one already-distributed menu,
  // without resubmitting its whole offering list the way updateMenu requires. Marks each touched
  // row `customized` — the same flag copyMenuContent already respects (a later non-REPLACE
  // distribution from master never overwrites a price an operator edited here).
  //
  // Una semana cerrada no se toca. Su precio no es un dato editable: es lo que se cobró. Los
  // pedidos de esa semana ya guardaron el suyo, así que cambiarlo no corrige nada de lo vendido
  // —sólo hace que el informe de una semana vieja cambie solo meses después—. Un período todavía
  // sin abrir sí se edita: es justamente cuando se arman los precios.
  public async updateMenuPrices(
    menuId: string,
    prices: readonly { sizeName: string; unitPriceMinor: number }[],
    context: OperationsContext,
  ) {
    return this.database
      .transaction(async (transaction) => {
        const [menu] = await transaction
          .select({
            cycleAlias: salesCycles.alias,
            cycleId: salesCycles.id,
            cycleStatus: salesCycles.status,
            operatingSiteId: weeklyMenus.operatingSiteId,
          })
          .from(weeklyMenus)
          .innerJoin(salesCycles, eq(salesCycles.id, weeklyMenus.salesCycleId))
          .where(eq(weeklyMenus.id, menuId))
          .limit(1);
        if (!menu) throw new OperationsNotFoundError('No se encontró el menú semanal');
        if (
          await this.cycleClosedIn(
            transaction,
            menu.cycleId,
            menu.operatingSiteId,
            menu.cycleStatus,
          )
        ) {
          throw new OperationsConflictError(
            `"${menu.cycleAlias}" ya está cerrado: ese precio es lo que se cobró y no se edita.`,
          );
        }

        const before: Record<string, number> = {};
        const after: Record<string, number> = {};
        for (const price of prices) {
          const [size] = await transaction
            .select({ id: productSizes.id })
            .from(productSizes)
            .where(eq(productSizes.code, catalogCode(price.sizeName)))
            .limit(1);
          if (!size) throw new OperationsConflictError(`El tamaño "${price.sizeName}" no existe`);

          const [existing] = await transaction
            .select({ id: weeklyMenuPrices.id, unitPriceMinor: weeklyMenuPrices.unitPriceMinor })
            .from(weeklyMenuPrices)
            .where(
              and(
                eq(weeklyMenuPrices.weeklyMenuId, menuId),
                eq(weeklyMenuPrices.productSizeId, size.id),
              ),
            )
            .limit(1);

          if (existing) {
            before[price.sizeName] = existing.unitPriceMinor;
            await transaction
              .update(weeklyMenuPrices)
              .set({ customized: true, unitPriceMinor: price.unitPriceMinor })
              .where(eq(weeklyMenuPrices.id, existing.id));
          } else {
            await transaction.insert(weeklyMenuPrices).values({
              customized: true,
              productSizeId: size.id,
              unitPriceMinor: price.unitPriceMinor,
              weeklyMenuId: menuId,
            });
          }
          after[price.sizeName] = price.unitPriceMinor;
        }

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'weekly_menu.prices_updated',
          actor: auditActor(context),
          after,
          before,
          correlationId: context.correlationId,
          entityId: menuId,
          entityType: 'weekly_menu',
          requestId: context.requestId,
          source: context.source,
        });

        return menuId;
      })
      .then(async (updatedMenuId) => {
        const menu = (await this.listMenus()).find(({ id }) => id === updatedMenuId);
        if (!menu) throw new Error('Updated menu could not be reloaded');
        return menu;
      })
      .catch(translateDatabaseConflict);
  }

  // "Debemos permitir borrar los menús sin pedidos cargados." Orders.weeklyMenuId is already
  // `onDelete: 'restrict'` at the database level, so a menu with orders against it can't actually
  // be deleted regardless — this check exists to give that a clear message instead of a raw
  // foreign-key error. Deleting a master cascades its own offerings/prices, never a regional
  // distributed copy (those are independent rows, deleted the same way one at a time).
  public async deleteMenu(menuId: string, context: OperationsContext): Promise<void> {
    await this.database
      .transaction(async (transaction) => {
        const [menu] = await transaction
          .select({ id: weeklyMenus.id })
          .from(weeklyMenus)
          .where(eq(weeklyMenus.id, menuId))
          .limit(1);
        if (!menu) throw new OperationsNotFoundError('No se encontró el menú semanal');

        const [orderCountRow] = await transaction
          .select({ count: sql<number>`count(*)` })
          .from(orders)
          .where(eq(orders.weeklyMenuId, menuId));
        if (Number(orderCountRow?.count ?? 0) > 0) {
          throw new OperationsConflictError(
            'Este menú ya tiene pedidos cargados — no se puede eliminar.',
          );
        }

        await transaction.delete(weeklyMenus).where(eq(weeklyMenus.id, menuId));

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'weekly_menu.deleted',
          actor: auditActor(context),
          correlationId: context.correlationId,
          entityId: menuId,
          entityType: 'weekly_menu',
          requestId: context.requestId,
          source: context.source,
        });
      })
      .catch(translateDatabaseConflict);
  }

  /**
   * Cerrar un período, a mano.
   *
   * Cerrar es decir "esta semana terminó": sus pedidos dejan de poder editarse y deja de aparecer
   * como el período actual. Se hace a mano y no por fecha porque una semana puede seguir
   * necesitando ajustes después de su fecha de cierre —un pedido que se reprograma, una entrega que
   * se rehace— y que el sistema la trabe sola dejaría a alguien sin poder arreglar algo real.
   *
   * Reabrir existe por la misma razón: si se cerró de más, tiene que haber vuelta atrás. Las dos
   * direcciones se auditan.
   *
   * Cada cocina cierra en su momento (2026-12-17): con `operatingSiteId` se cierra o se reabre sólo
   * esa ciudad; sin ciudad, todas. La semana entera queda cerrada (`sales_cycles.status`) cuando ya
   * no queda ninguna ciudad abierta, así que "CLOSED" en la semana siempre quiere decir todas.
   */
  public async setCycleClosed(
    cycleId: string,
    closed: boolean,
    context: OperationsContext,
    operatingSiteId: string | null = null,
  ) {
    const { freeze, ...result } = await this.closeOrReopenCycle(
      cycleId,
      closed,
      context,
      operatingSiteId,
    );
    // Sólo lo que se cerró ahora: la planilla de una ciudad ya cerrada queda como estaba.
    for (const siteId of freeze)
      await this.freezeKitchenSheet(cycleId, siteId, context.actorUserId ?? null);
    return result;
  }

  /** Marca el período como cerrado (o abierto, con null) en esas ciudades. */
  private async markSitesClosed(
    transaction: DatabaseTransaction,
    cycleId: string,
    siteIds: readonly string[],
    closedAt: Date | null,
    context: OperationsContext,
  ) {
    if (siteIds.length === 0) return;
    const updatedByUserId = context.actorUserId ?? null;
    // Abrir no crea filas: una ciudad sin fila ya está abierta.
    if (closedAt === null) {
      await transaction
        .update(salesCycleSiteDates)
        .set({ closedAt: null, updatedAt: new Date(), updatedByUserId })
        .where(
          and(
            eq(salesCycleSiteDates.salesCycleId, cycleId),
            inArray(salesCycleSiteDates.operatingSiteId, [...siteIds]),
          ),
        );
      return;
    }
    await transaction
      .insert(salesCycleSiteDates)
      .values(
        siteIds.map((operatingSiteId) => ({
          closedAt,
          operatingSiteId,
          salesCycleId: cycleId,
          updatedByUserId,
        })),
      )
      .onConflictDoUpdate({
        set: { closedAt, updatedAt: new Date(), updatedByUserId },
        target: [salesCycleSiteDates.salesCycleId, salesCycleSiteDates.operatingSiteId],
      });
  }

  /** Reabre una ciudad. Si estaba cerrada la semana entera, las demás siguen cerradas. */
  private async reopenSite(
    transaction: DatabaseTransaction,
    cycleId: string,
    operatingSiteId: string,
    weekClosed: boolean,
    context: OperationsContext,
  ) {
    if (weekClosed) {
      const others = await transaction
        .select({ id: operatingSites.id })
        .from(operatingSites)
        .where(ne(operatingSites.id, operatingSiteId));
      await this.markSitesClosed(
        transaction,
        cycleId,
        others.map((site) => site.id),
        new Date(),
        context,
      );
      await transaction
        .update(salesCycles)
        .set({ status: 'OPEN', updatedAt: new Date() })
        .where(eq(salesCycles.id, cycleId));
    }
    await this.markSitesClosed(transaction, cycleId, [operatingSiteId], null, context);
  }

  /**
   * Las ciudades que participan de un período: las activas con menú propio o con pedidos. Si el
   * período sólo tiene la semana general, todas las activas. Una ciudad que no lo usa no tiene que
   * cerrarlo para que la semana termine.
   */
  private async cycleSiteIds(transaction: DatabaseTransaction, cycleId: string) {
    const active = await transaction
      .select({ id: operatingSites.id })
      .from(operatingSites)
      .where(eq(operatingSites.active, true));
    const withMenu = await transaction
      .selectDistinct({ id: weeklyMenus.operatingSiteId })
      .from(weeklyMenus)
      .where(and(eq(weeklyMenus.salesCycleId, cycleId), isNotNull(weeklyMenus.operatingSiteId)));
    if (withMenu.length === 0) return active.map((site) => site.id);
    const withOrders = await transaction
      .selectDistinct({ id: orders.operatingSiteId })
      .from(orders)
      .where(and(eq(orders.salesCycleId, cycleId), ne(orders.status, 'CANCELLED')));
    const used = new Set([...withMenu, ...withOrders].map((row) => row.id));
    return active.map((site) => site.id).filter((id) => used.has(id));
  }

  private async closeOrReopenCycle(
    cycleId: string,
    closed: boolean,
    context: OperationsContext,
    operatingSiteId: string | null,
  ) {
    return this.database
      .transaction(async (transaction) => {
        const [current] = await transaction
          .select({
            alias: salesCycles.alias,
            closeAt: salesCycles.closeAt,
            openAt: salesCycles.openAt,
            status: salesCycles.status,
          })
          .from(salesCycles)
          .where(eq(salesCycles.id, cycleId))
          // Dos ciudades que cierran a la vez: la segunda ve a la primera y cierra la semana.
          .for('update')
          .limit(1);
        if (!current) throw new OperationsNotFoundError('No se encontró el período de venta');

        const allSites = await transaction
          .select({ id: operatingSites.id, name: operatingSites.displayName })
          .from(operatingSites)
          .orderBy(asc(operatingSites.createdAt));
        const sites = operatingSiteId
          ? allSites.filter((site) => site.id === operatingSiteId)
          : allSites;
        if (operatingSiteId && sites.length === 0)
          throw new OperationsNotFoundError('No se encontró la ciudad');

        const weekWasClosed = current.status === 'CLOSED';
        const closedBefore = new Set(
          (
            await transaction
              .select({ id: salesCycleSiteDates.operatingSiteId })
              .from(salesCycleSiteDates)
              .where(
                and(
                  eq(salesCycleSiteDates.salesCycleId, cycleId),
                  isNotNull(salesCycleSiteDates.closedAt),
                ),
              )
          ).map((row) => row.id),
        );
        const closingNow = closed
          ? sites.filter((site) => !weekWasClosed && !closedBefore.has(site.id))
          : [];
        // La semana termina al cerrarla entera, o al cerrar la última ciudad que quedaba abierta.
        const stillOpen =
          closed && operatingSiteId
            ? (await this.cycleSiteIds(transaction, cycleId)).filter(
                (id) => id !== operatingSiteId && !closedBefore.has(id),
              )
            : [];
        const weekClosed = closed && (weekWasClosed || stillOpen.length === 0);

        if (closed) {
          await this.markSitesClosed(
            transaction,
            cycleId,
            closingNow.map((site) => site.id),
            new Date(),
            context,
          );
          if (weekClosed)
            await transaction
              .update(salesCycles)
              .set({ status: 'CLOSED', updatedAt: new Date() })
              .where(eq(salesCycles.id, cycleId));
        } else if (operatingSiteId) {
          await this.reopenSite(transaction, cycleId, operatingSiteId, weekWasClosed, context);
        } else {
          await transaction
            .update(salesCycleSiteDates)
            .set({ closedAt: null, updatedAt: new Date() })
            .where(eq(salesCycleSiteDates.salesCycleId, cycleId));
          await transaction
            .update(salesCycles)
            .set({ status: 'OPEN', updatedAt: new Date() })
            .where(eq(salesCycles.id, cycleId));
        }
        const status = closed ? 'CLOSED' : 'OPEN';

        /*
         * Al cerrar, lo que quedó sin vender se da de baja solo.
         *
         * Es lo que pasa de verdad: terminada la semana, el excedente que no se colocó no se
         * arrastra a la siguiente. Hacerlo automático evita el paso manual que nadie iba a hacer y
         * deja el número de la semana cerrado en vez de eternamente pendiente.
         *
         * Reabrir no borra estas bajas: son un hecho registrado, no un estado. Si se vuelve a
         * cerrar, `disponible` ya descuenta lo dado de baja, así que la segunda vez no da nada y no
         * se duplica.
         */
        /*
         * Al cerrar, lo que quedó sin vender pasa solo al stock de períodos anteriores
         * (STOCK_LOTS_PLAN.md): un lote por variedad y tamaño, de este período, en su ciudad, que
         * se vende hasta un mes después del cierre. Sale de este período como una baja con ese
         * motivo —así su número cierra en cero y reabrir y volver a cerrar no lo duplica— y se
         * corrige después en Cocina → Stock. Sólo se avisa: no hay que confirmar nada.
         */
        const lotsCreated: {
          familyName: string;
          operatingSiteName: string;
          quantityUnits: number;
          variantName: string;
        }[] = [];
        if (closed) {
          const expiresAt = new Date((current.closeAt ?? new Date()).getTime() + LOT_LIFETIME_MS);
          // Sale de este período como baja de esa ciudad y entra a su lote.
          const carry = async (row: SurplusRow, site: { id: string; name: string }) => {
            await transaction.insert(surplusWriteoffs).values({
              actorUserId: context.actorUserId ?? null,
              familyName: row.familyName,
              operatingSiteId: site.id,
              quantityUnits: row.disponible,
              reason: 'Cierre de período: pasó al stock de períodos anteriores.',
              salesCycleId: cycleId,
              variantName: row.variantName,
            });
            // Si ya hay un lote de esa variedad (de pedidos cancelados que pasaron a stock),
            // se suma ahí: un solo "Keto 400 · Octubre 4" por ciudad.
            await this.addToVarietyLot(
              transaction,
              {
                familyName: row.familyName,
                operatingSiteId: site.id,
                salesCycleId: cycleId,
                variantName: row.variantName,
              },
              row.disponible,
              { actorUserId: context.actorUserId ?? null, expiresAt },
            );
            const same = lotsCreated.find(
              (lot) =>
                lot.operatingSiteName === site.name &&
                lot.familyName === row.familyName &&
                lot.variantName === row.variantName,
            );
            if (same) same.quantityUnits += row.disponible;
            else
              lotsCreated.push({
                familyName: row.familyName,
                operatingSiteName: site.name,
                quantityUnits: row.disponible,
                variantName: row.variantName,
              });
          };
          // Primero el stock de cada ciudad que cierra, a un lote en esa ciudad
          // (STOCK_POR_CIUDAD_PLAN.md). Lo de una que sigue abierta todavía se está vendiendo.
          for (const site of sites) {
            const rows = await this.surplusRows(transaction, cycleId, site.id);
            for (const row of rows.values()) if (row.disponible > 0) await carry(row, site);
          }
          // Lo que sobra sin ser stock de ninguna ciudad (se cocinó de más): a la ciudad que más
          // vendió esa variedad, como antes.
          const rest = weekClosed
            ? [...(await this.surplusRows(transaction, cycleId)).values()].filter(
                (row) => row.disponible > 0,
              )
            : [];
          if (rest.length > 0) {
            const siteOf = await this.leftoverSite(transaction, cycleId);
            for (const row of rest) {
              const site = siteOf(row.familyName, row.variantName);
              if (site) await carry(row, site);
            }
          }
        }
        const carried = lotsCreated.reduce((sum, lot) => sum + lot.quantityUnits, 0);

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: closed ? 'sales_cycle.closed' : 'sales_cycle.reopened',
          actor: auditActor(context),
          after: { status, stockLotUnits: carried },
          before: {
            status:
              weekWasClosed || (operatingSiteId && closedBefore.has(operatingSiteId))
                ? 'CLOSED'
                : current.status,
          },
          correlationId: context.correlationId,
          entityId: cycleId,
          entityType: 'sales_cycle',
          // Qué ciudad: sin ella, fueron todas.
          metadata: {
            alias: current.alias,
            ...(operatingSiteId
              ? { operatingSiteId, operatingSiteName: sites[0]?.name ?? null }
              : {}),
          },
          requestId: context.requestId,
          source: context.source,
        });

        return {
          alias: current.alias,
          // Qué planillas congelar: las de las ciudades que cerraron y, al terminar, la de todas.
          freeze: [
            ...closingNow.map((site) => site.id),
            ...(weekClosed && !weekWasClosed ? [null] : []),
          ],
          id: cycleId,
          status,
          // Lo que pasó al stock de períodos anteriores, para avisarlo al cerrar.
          stockLots: lotsCreated.sort(compareProducts),
        };
      })
      .catch(translateDatabaseConflict);
  }

  public async publishMenu(menuId: string, context: OperationsContext) {
    await this.database.transaction(async (transaction) => {
      const [current] = await transaction
        .select({
          cycleStatus: salesCycles.status,
          operatingSiteId: weeklyMenus.operatingSiteId,
          salesCycleId: weeklyMenus.salesCycleId,
          status: weeklyMenus.status,
        })
        .from(weeklyMenus)
        .innerJoin(salesCycles, eq(salesCycles.id, weeklyMenus.salesCycleId))
        .where(eq(weeklyMenus.id, menuId))
        .limit(1);
      if (!current) throw new OperationsNotFoundError('No se encontró el menú semanal');
      if (current.status !== 'DRAFT')
        throw new OperationsConflictError('Sólo se pueden publicar menús en borrador');

      const publishedAt = new Date();
      await transaction
        .update(weeklyMenus)
        .set({ publishedAt, status: 'PUBLISHED', updatedAt: publishedAt })
        .where(eq(weeklyMenus.id, menuId));
      // Publicar el menú de una ciudad abre esa ciudad; las que ya cerraron siguen cerradas.
      if (current.operatingSiteId)
        await this.reopenSite(
          transaction,
          current.salesCycleId,
          current.operatingSiteId,
          current.cycleStatus === 'CLOSED',
          context,
        );
      await transaction
        .update(salesCycles)
        .set({ status: 'OPEN', updatedAt: publishedAt })
        .where(eq(salesCycles.id, current.salesCycleId));

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'weekly_menu.published',
        actor: auditActor(context),
        after: { status: 'PUBLISHED' },
        before: { status: current.status },
        correlationId: context.correlationId,
        entityId: menuId,
        entityType: 'weekly_menu',
        requestId: context.requestId,
        source: context.source,
      });
    });

    const menu = (await this.listMenus()).find(({ id }) => id === menuId);
    if (!menu) throw new OperationsNotFoundError('No se encontró el menú semanal');
    return menu;
  }

  /**
   * Materialises a regional revision of a master menu for each selected operation. A distribution
   * never composes global plus regional at order time: it writes a concrete revision that an order
   * can reference as a stable snapshot (ADR-028).
   *
   * `CREATE_MISSING` only creates where no regional revision exists. `UPDATE_UNCUSTOMIZED` also
   * refreshes the rows nobody edited locally. `REPLACE` overwrites customised rows too, which is
   * why it needs its own permission and an explicit confirmation from the caller.
   */
  public async distributeMenu(
    menuId: string,
    input: MenuDistributionInput,
    context: OperationsContext,
  ) {
    return this.database
      .transaction(async (transaction) => {
        const [master] = await transaction
          .select({
            id: weeklyMenus.id,
            operatingSiteId: weeklyMenus.operatingSiteId,
            salesCycleId: weeklyMenus.salesCycleId,
            status: weeklyMenus.status,
          })
          .from(weeklyMenus)
          .where(eq(weeklyMenus.id, menuId))
          .limit(1);
        if (!master) throw new OperationsNotFoundError('No se encontró el menú semanal');
        if (master.operatingSiteId !== null)
          throw new OperationsConflictError(
            'Sólo un menú global puede distribuirse; este ya pertenece a una operación',
          );
        if (input.mode === 'REPLACE' && !input.confirmedReplace)
          throw new OperationsConflictError(
            'Reemplazar personalizaciones regionales requiere confirmación explícita',
          );

        const masterPrices = await transaction
          .select({
            currency: weeklyMenuPrices.currency,
            productSizeId: weeklyMenuPrices.productSizeId,
            unitPriceMinor: weeklyMenuPrices.unitPriceMinor,
          })
          .from(weeklyMenuPrices)
          .where(eq(weeklyMenuPrices.weeklyMenuId, master.id));
        const masterOfferingsWithKind = await transaction
          .select({
            composable: sql<boolean>`${productFamilies.kind} = 'COMPOSABLE'`,
            currency: weeklyMenuOfferings.currency,
            description: weeklyMenuOfferings.description,
            id: weeklyMenuOfferings.id,
            productVariantId: weeklyMenuOfferings.productVariantId,
            unitPriceMinor: weeklyMenuOfferings.unitPriceMinor,
          })
          .from(weeklyMenuOfferings)
          .innerJoin(productVariants, eq(productVariants.id, weeklyMenuOfferings.productVariantId))
          .innerJoin(productFamilies, eq(productFamilies.id, productVariants.productFamilyId))
          .where(eq(weeklyMenuOfferings.weeklyMenuId, master.id));
        const masterOfferings = masterOfferingsWithKind.map((row) => ({
          currency: row.currency,
          description: row.description,
          id: row.id,
          productVariantId: row.productVariantId,
          unitPriceMinor: row.unitPriceMinor,
        }));
        const composableOfferingIds = new Set(
          masterOfferingsWithKind.filter((row) => row.composable).map((row) => row.id),
        );
        const masterItems = await transaction
          .select({
            dishName: weeklyMenuItems.dishName,
            offeringId: weeklyMenuItems.offeringId,
            slot: weeklyMenuItems.slot,
          })
          .from(weeklyMenuItems)
          .where(
            inArray(
              weeklyMenuItems.offeringId,
              masterOfferings.map(({ id }) => id),
            ),
          );

        const results: MenuDistributionResult[] = [];

        for (const operatingSiteId of input.operatingSiteIds) {
          const [site] = await transaction
            .select({ id: operatingSites.id })
            .from(operatingSites)
            .where(and(eq(operatingSites.id, operatingSiteId), eq(operatingSites.active, true)))
            .limit(1);
          if (!site) throw new OperationsNotFoundError('No se encontró la sede');

          const [existing] = await transaction
            .select({ id: weeklyMenus.id, status: weeklyMenus.status })
            .from(weeklyMenus)
            .where(
              and(
                eq(weeklyMenus.salesCycleId, master.salesCycleId),
                eq(weeklyMenus.operatingSiteId, operatingSiteId),
              ),
            )
            .for('update')
            .limit(1);

          if (existing && input.mode === 'CREATE_MISSING') {
            results.push({
              operatingSiteId,
              outcome: 'SKIPPED_EXISTING',
              weeklyMenuId: existing.id,
            });
            continue;
          }

          /*
           * Una revisión publicada también se actualiza (2026-10-28).
           *
           * Antes se salteaba "para no cambiar lo que los pedidos ya tomaron", y el resultado fue el
           * contrario: se corrigió el menú de la semana y las ciudades siguieron vendiendo la carga
           * con el error. Los pedidos no dependen de esto —cada uno guardó su precio y sus platos
           * elegidos, y las opciones conservan su id porque se actualizan en el lugar—; lo que una
           * ciudad personalizó a mano sigue sin pisarse, salvo en REPLACE.
           */

          const regionalId =
            existing?.id ??
            (
              await transaction
                .insert(weeklyMenus)
                .values({
                  operatingSiteId,
                  salesCycleId: master.salesCycleId,
                  sourceMenuId: master.id,
                  status: 'DRAFT',
                })
                .returning({ id: weeklyMenus.id })
            )[0]?.id;
          if (!regionalId) throw new Error('Regional menu creation did not return a row');

          // Intuitivo availability is per site: a city with it switched off in Ajustes never gets
          // the composable offering copied in, regardless of what the master week includes.
          const siteAllowsIntuitivo =
            composableOfferingIds.size === 0 ||
            (await this.isIntuitivoEnabledForSite(transaction, operatingSiteId));
          const siteOfferings = siteAllowsIntuitivo
            ? masterOfferings
            : masterOfferings.filter((offering) => !composableOfferingIds.has(offering.id));
          const siteItems = siteAllowsIntuitivo
            ? masterItems
            : masterItems.filter((item) => !composableOfferingIds.has(item.offeringId));

          const replacing = input.mode === 'REPLACE';
          const refreshed = await this.copyMenuContent(transaction, {
            items: siteItems,
            offerings: siteOfferings,
            prices: masterPrices,
            replacing,
            targetMenuId: regionalId,
          });

          results.push({
            operatingSiteId,
            outcome: existing ? (replacing ? 'REPLACED' : 'REFRESHED') : 'CREATED',
            preservedCustomizations: refreshed.preserved,
            weeklyMenuId: regionalId,
          });
        }

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'weekly_menu.distributed',
          actor: auditActor(context),
          after: {
            mode: input.mode,
            results: results.map((result) => ({
              operatingSiteId: result.operatingSiteId,
              outcome: result.outcome,
            })),
          },
          correlationId: context.correlationId,
          entityId: master.id,
          entityType: 'weekly_menu',
          requestId: context.requestId,
          source: context.source,
        });

        return results;
      })
      .catch(translateDatabaseConflict);
  }

  /** Copies master content onto a regional revision, leaving customised rows alone unless replacing. */
  private async copyMenuContent(
    transaction: DatabaseTransaction,
    input: {
      items: readonly { dishName: string; offeringId: string; slot: number }[];
      offerings: readonly {
        currency: string;
        description: string | null;
        id: string;
        productVariantId: string;
        unitPriceMinor: number | null;
      }[];
      prices: readonly {
        currency: string;
        productSizeId: string;
        unitPriceMinor: number;
      }[];
      replacing: boolean;
      targetMenuId: string;
    },
  ): Promise<{ preserved: number }> {
    let preserved = 0;

    const existingPrices = await transaction
      .select({
        customized: weeklyMenuPrices.customized,
        id: weeklyMenuPrices.id,
        productSizeId: weeklyMenuPrices.productSizeId,
      })
      .from(weeklyMenuPrices)
      .where(eq(weeklyMenuPrices.weeklyMenuId, input.targetMenuId));

    for (const price of input.prices) {
      const current = existingPrices.find((row) => row.productSizeId === price.productSizeId);
      if (current?.customized && !input.replacing) {
        preserved += 1;
        continue;
      }
      if (current) {
        await transaction
          .update(weeklyMenuPrices)
          .set({
            currency: price.currency,
            customized: false,
            unitPriceMinor: price.unitPriceMinor,
          })
          .where(eq(weeklyMenuPrices.id, current.id));
        continue;
      }
      await transaction.insert(weeklyMenuPrices).values({
        currency: price.currency,
        productSizeId: price.productSizeId,
        unitPriceMinor: price.unitPriceMinor,
        weeklyMenuId: input.targetMenuId,
      });
    }

    const existingOfferings = await transaction
      .select({
        customized: weeklyMenuOfferings.customized,
        id: weeklyMenuOfferings.id,
        productVariantId: weeklyMenuOfferings.productVariantId,
      })
      .from(weeklyMenuOfferings)
      .where(eq(weeklyMenuOfferings.weeklyMenuId, input.targetMenuId));

    for (const offering of input.offerings) {
      const current = existingOfferings.find(
        (row) => row.productVariantId === offering.productVariantId,
      );
      if (current?.customized && !input.replacing) {
        preserved += 1;
        continue;
      }

      const targetOfferingId =
        current?.id ??
        (
          await transaction
            .insert(weeklyMenuOfferings)
            .values({
              currency: offering.currency,
              description: offering.description,
              productVariantId: offering.productVariantId,
              weeklyMenuId: input.targetMenuId,
              ...(offering.unitPriceMinor === null
                ? {}
                : { unitPriceMinor: offering.unitPriceMinor }),
            })
            .returning({ id: weeklyMenuOfferings.id })
        )[0]?.id;
      if (!targetOfferingId) throw new Error('Regional offering upsert did not return a row');

      if (current) {
        await transaction
          .update(weeklyMenuOfferings)
          .set({
            customized: false,
            description: offering.description,
            unitPriceMinor: offering.unitPriceMinor,
          })
          .where(eq(weeklyMenuOfferings.id, current.id));
      }

      // Dishes are replaced as a unit: a partially refreshed composition is not a valid menu.
      await transaction
        .delete(weeklyMenuItems)
        .where(eq(weeklyMenuItems.offeringId, targetOfferingId));
      const dishes = input.items.filter((item) => item.offeringId === offering.id);
      if (dishes.length > 0) {
        await transaction.insert(weeklyMenuItems).values(
          dishes.map((dish) => ({
            dishName: dish.dishName,
            offeringId: targetOfferingId,
            slot: dish.slot,
          })),
        );
      }
    }

    return { preserved };
  }

  public async createOrder(input: OrderInput, context: OperationsContext) {
    return this.database
      .transaction((transaction) => this.createOrderInTransaction(transaction, input, context))
      .catch(translateDatabaseConflict);
  }

  /**
   * Marcar un pedido como cobrado, o desmarcarlo.
   *
   * Un tilde, no una contabilidad. La sección Pagos tenía tres estados, rendiciones de repartidor y
   * conciliación de transferencias, y en producción nunca registró un movimiento: lo que la
   * operación necesita saber de un pedido es si está cobrado.
   *
   * Queda quién lo tildó y cuándo, y se audita: es una afirmación sobre plata, no una preferencia
   * de pantalla, y desmarcar tiene que poder rastrearse igual que marcar.
   */
  public async setOrderPaid(
    orderId: string,
    paid: boolean,
    context: OperationsContext & { actorUserId: string },
    /** Una parte de un pago dividido (2026-11-17). Sin parte, todas. */
    part?: number,
  ) {
    return this.database
      .transaction(async (transaction) => {
        const [current] = await transaction
          .select({
            paidAt: orders.paidAt,
            paymentExpectation: orders.paymentExpectation,
            publicNumber: orders.publicNumber,
          })
          .from(orders)
          .where(eq(orders.id, orderId))
          .limit(1);
        if (!current) throw new OperationsNotFoundError('No se encontró el pedido');
        if (paid && isNoCharge(current.paymentExpectation))
          throw new OperationsConflictError('Un pedido sin pago no se cobra.');

        const paidAt = paid ? new Date() : null;
        const parts = await transaction
          .select({ position: orderPaymentParts.position })
          .from(orderPaymentParts)
          .where(eq(orderPaymentParts.orderId, orderId));
        if (part !== undefined && !parts.some((row) => row.position === part))
          throw new OperationsNotFoundError('No se encontró esa parte del pago');
        if (parts.length > 0) {
          // Cada parte tiene su tilde; el del pedido sale de ellas.
          await transaction
            .update(orderPaymentParts)
            .set({
              paidAt,
              paidByUserId: paid ? context.actorUserId : null,
              updatedAt: new Date(),
            })
            .where(
              part === undefined
                ? eq(orderPaymentParts.orderId, orderId)
                : and(eq(orderPaymentParts.orderId, orderId), eq(orderPaymentParts.position, part)),
            );
          await syncPaidFromParts(transaction, orderId);
        } else {
          await transaction
            .update(orders)
            .set({
              paidAt,
              paidByUserId: paid ? context.actorUserId : null,
              updatedAt: new Date(),
            })
            .where(eq(orders.id, orderId));
        }

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: paid ? 'order.marked_paid' : 'order.marked_unpaid',
          actor: auditActor(context),
          after: { paidAt: paidAt?.toISOString() ?? null },
          before: { paidAt: current.paidAt?.toISOString() ?? null },
          correlationId: context.correlationId,
          entityId: orderId,
          entityType: 'order',
          metadata: { part: part ?? null, publicNumber: current.publicNumber },
          requestId: context.requestId,
          source: context.source,
        });

        return orderId;
      })
      .then(async (id) => {
        const order = await this.loadOrder(this.database, id);
        if (!order) throw new Error('Order could not be reloaded');
        return order;
      })
      .catch(translateDatabaseConflict);
  }

  /**
   * Marcar o desmarcar "NUEVO" desde la lista (2026-11-01), sin confirmación. Vale para el cliente
   * en ese período: se marca en todos sus pedidos del período del pedido tocado, y no en los de
   * otros períodos. Devuelve los pedidos que cambiaron, para actualizar la lista en el lugar.
   */
  // --- Tags personalizables (TAGS_Y_STOCK_CON_NOMBRE_PLAN.md, 2026-11-28) ----------------------

  public async listTags() {
    return listTags(this.database);
  }

  /** Alta (`id` null) o edición de un tag, auditada. */
  public async saveTag(id: string | null, input: TagInput, context: OperationsContext) {
    return this.database
      .transaction(async (transaction) => {
        const before = id ? await getTag(transaction, id) : null;
        if (id && !before) throw new OperationsNotFoundError('No se encontró el tag');
        const tagId = await saveTag(transaction, id, input, context.actorUserId ?? null);
        const after = await getTag(transaction, tagId);
        if (!after) throw new Error('Tag save did not return a row');
        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: id ? 'tag.updated' : 'tag.created',
          actor: auditActor(context),
          after: after as unknown as JsonValue,
          ...(before ? { before: before as unknown as JsonValue } : {}),
          correlationId: context.correlationId,
          entityId: tagId,
          entityType: 'tag',
          requestId: context.requestId,
          source: context.source,
        });
        return after;
      })
      .catch(translateDatabaseConflict);
  }

  /**
   * Reemplaza los tags propios de un cliente o de un pedido. Sólo acepta tags activos que se
   * puedan poner ahí; en un pedido, además, que valgan en su ciudad. Uno archivado que ya tenía se
   * conserva.
   */
  public async setTags(
    target: { customerId: string } | { orderId: string },
    tagIds: readonly string[],
    context: OperationsContext,
  ) {
    return this.database
      .transaction(async (transaction) => {
        const all = await listTags(transaction);
        const isOrder = 'orderId' in target;
        let siteId: string | null = null;
        let current: readonly string[];
        if (isOrder) {
          const [order] = await transaction
            .select({ siteId: orders.operatingSiteId })
            .from(orders)
            .where(eq(orders.id, target.orderId))
            .limit(1);
          if (!order) throw new OperationsNotFoundError('No se encontró el pedido');
          siteId = order.siteId;
          current = (
            await transaction
              .select({ tagId: orderTags.tagId })
              .from(orderTags)
              .where(eq(orderTags.orderId, target.orderId))
          ).map((row) => row.tagId);
        } else {
          const [customer] = await transaction
            .select({ id: customers.id })
            .from(customers)
            .where(eq(customers.id, target.customerId))
            .limit(1);
          if (!customer) throw new OperationsNotFoundError('No se encontró el cliente');
          current = (
            await transaction
              .select({ tagId: customerTags.tagId })
              .from(customerTags)
              .where(eq(customerTags.customerId, target.customerId))
          ).map((row) => row.tagId);
        }
        for (const tagId of tagIds) {
          const tag = all.find((candidate) => candidate.id === tagId);
          if (!tag) throw new OperationsNotFoundError('No se encontró el tag');
          if (current.includes(tagId)) continue;
          if (!tag.active) throw new OperationsConflictError(`"${tag.name}" está archivado.`);
          if (tag.appliesTo !== 'BOTH' && tag.appliesTo !== (isOrder ? 'ORDER' : 'CUSTOMER'))
            throw new OperationsConflictError(
              `"${tag.name}" se pone sólo a ${tag.appliesTo === 'ORDER' ? 'pedidos' : 'clientes'}.`,
            );
          if (isOrder && !tagAppliesToSite(tag, siteId))
            throw new OperationsConflictError(
              `"${tag.name}" no se usa en la ciudad de este pedido.`,
            );
        }
        const actor = context.actorUserId ?? null;
        if (isOrder) await replaceOrderTags(transaction, target.orderId, tagIds, actor);
        else await replaceCustomerTags(transaction, target.customerId, tagIds, actor);
        const names = (ids: readonly string[]) =>
          ids.map((id) => all.find((tag) => tag.id === id)?.name ?? id);
        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: isOrder ? 'order.tags_changed' : 'customer.tags_changed',
          actor: auditActor(context),
          after: { tags: names(tagIds) },
          before: { tags: names(current) },
          correlationId: context.correlationId,
          entityId: isOrder ? target.orderId : target.customerId,
          entityType: isOrder ? 'order' : 'customer',
          requestId: context.requestId,
          source: context.source,
        });
        return isOrder
          ? ((await tagsByOrder(transaction, [target.orderId])).get(target.orderId) ?? [])
          : ((await tagsByCustomer(transaction, [target.customerId])).get(target.customerId) ?? []);
      })
      .catch(translateDatabaseConflict);
  }

  /**
   * Una vianda del stock lleva, o no, etiqueta con el nombre de quien la compra (2026-11-28). Por
   * defecto sí: se desmarca si la etiqueta de cuando se cocinó alcanza.
   */
  public async setItemNameLabel(
    orderId: string,
    itemId: string,
    nameLabel: boolean,
    context: OperationsContext,
  ) {
    return this.database.transaction(async (transaction) => {
      const [item] = await transaction
        .update(orderItems)
        .set({ nameLabel })
        .where(and(eq(orderItems.id, itemId), eq(orderItems.orderId, orderId)))
        .returning({ id: orderItems.id, stockLotId: orderItems.stockLotId });
      if (!item) throw new OperationsNotFoundError('No se encontró el ítem del pedido');
      if (!item.stockLotId)
        throw new OperationsConflictError('Sólo las viandas del stock llevan etiqueta con nombre.');
      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'order.item_name_label',
        actor: auditActor(context),
        after: { itemId, nameLabel },
        correlationId: context.correlationId,
        entityId: orderId,
        entityType: 'order',
        requestId: context.requestId,
        source: context.source,
      });
      return { itemId, nameLabel };
    });
  }

  public async setOrderNew(orderId: string, isNew: boolean, context: OperationsContext) {
    return this.database
      .transaction(async (transaction) => {
        const [current] = await transaction
          .select({
            customerId: orders.customerId,
            publicNumber: orders.publicNumber,
            salesCycleId: orders.salesCycleId,
          })
          .from(orders)
          .where(eq(orders.id, orderId))
          .limit(1);
        if (!current) throw new OperationsNotFoundError('No se encontró el pedido');

        const changed = await transaction
          .update(orders)
          .set({ isNewOverride: isNew, updatedAt: new Date() })
          .where(
            and(
              eq(orders.customerId, current.customerId),
              eq(orders.salesCycleId, current.salesCycleId),
            ),
          )
          .returning({ id: orders.id });

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: isNew ? 'order.marked_new' : 'order.marked_not_new',
          actor: auditActor(context),
          after: { isNew, orderIds: changed.map((row) => row.id) },
          correlationId: context.correlationId,
          entityId: orderId,
          entityType: 'order',
          metadata: { publicNumber: current.publicNumber },
          requestId: context.requestId,
          source: context.source,
        });
        return { isNew, orderIds: changed.map((row) => row.id) };
      })
      .catch(translateDatabaseConflict);
  }

  /**
   * Si lo que se manda a cocinar queda igual: los mismos renglones que no salen del stock, con su
   * variedad, sus unidades y sus platos. Vender un stock a quien ya tenía un pedido suele pasar con
   * el período cerrado, que es cuando el sobrante pasa a stock.
   */
  private async sameCookedItems(
    transaction: DatabaseTransaction,
    orderId: string,
    items: NonNullable<OrderUpdateInput['items']>,
  ) {
    const current = await transaction
      .select({
        id: orderItems.id,
        offeringId: orderItems.offeringId,
        quantityUnits: orderItems.quantityUnits,
      })
      .from(orderItems)
      .where(and(eq(orderItems.orderId, orderId), isNull(orderItems.stockLotId)));
    const selections =
      current.length === 0
        ? []
        : await transaction
            .select({
              dishName: orderItemSelections.dishNameSnapshot,
              familyName: orderItemSelections.sourceFamilySnapshot,
              orderItemId: orderItemSelections.orderItemId,
            })
            .from(orderItemSelections)
            .where(
              inArray(
                orderItemSelections.orderItemId,
                current.map((item) => item.id),
              ),
            )
            .orderBy(asc(orderItemSelections.slot));
    const line = (
      offeringId: string | null,
      quantityUnits: number,
      dishes: readonly (readonly [string, string])[],
    ) => JSON.stringify([offeringId, quantityUnits, dishes]);
    const before = current.map((item) =>
      line(
        item.offeringId,
        item.quantityUnits,
        selections
          .filter((selection) => selection.orderItemId === item.id)
          .map((selection) => [selection.familyName ?? '', selection.dishName] as const),
      ),
    );
    const after = items
      .filter((item) => !item.stockLotId)
      .map((item) =>
        line(
          item.offeringId,
          item.quantityUnits,
          item.selectedDishes?.map((dish) => [dish.familyName, dish.dishName] as const) ??
            item.selectedDishNames?.map((dishName) => ['', dishName] as const) ??
            [],
        ),
      );
    return JSON.stringify(before.sort()) === JSON.stringify(after.sort());
  }

  public async updateOrder(
    orderId: string,
    input: OrderUpdateInput,
    allowCycleOverride: boolean,
    context: OperationsContext,
  ) {
    await this.database.transaction(async (transaction) => {
      const [current] = await transaction
        .select({
          closeAt: salesCycles.closeAt,
          customerId: orders.customerId,
          cycleStatus: salesCycles.status,
          salesCycleId: orders.salesCycleId,
          deliveryAddress: orders.deliveryAddressSnapshot,
          deliveryAddressId: orders.deliveryAddressId,
          deliveryDate: orders.deliveryDate,
          deliveryLocationUrl: orders.deliveryLocationUrlSnapshot,
          menuId: orders.weeklyMenuId,
          // La regla del Intuitivo es por ciudad: editar un pedido tiene que usar la de su ciudad.
          operatingSiteId: orders.operatingSiteId,
          notes: orders.notes,
          deliveryAddressLine2: orders.deliveryAddressLine2,
          deliveryDayText: orders.deliveryDayText,
          deliveryTimeSlot: orders.deliveryTimeSlot,
          paidAt: orders.paidAt,
          paidByUserId: orders.paidByUserId,
          paymentExpectation: orders.paymentExpectation,
          status: orders.status,
          totalMinor: orders.totalMinor,
        })
        .from(orders)
        .innerJoin(salesCycles, eq(salesCycles.id, orders.salesCycleId))
        .where(eq(orders.id, orderId))
        .for('update')
        .limit(1);
      if (!current) throw new OperationsNotFoundError('No se encontró el pedido');
      // Lo que se cocina (platos y comentario a la cocina) queda fijo cuando cierra el período o
      // el pedido pasa a producción. La dirección, la entrega, el pago y las notas pueden cambiar
      // hasta el reparto, así que no se traban.
      // Sumar o sacar viandas del stock no cambia lo que se cocina: ya están hechas (2026-12-17).
      const changesComposition =
        input.dietaryInstructions !== undefined ||
        (input.items !== undefined &&
          !(await this.sameCookedItems(transaction, orderId, input.items)));
      // El cierre de la ciudad del pedido, que puede no ser el de la semana (2026-11-16).
      const closeAt = await this.siteCloseAt(
        transaction,
        current.salesCycleId,
        current.operatingSiteId,
        current.closeAt,
      );
      const cycleLocked =
        new Date() >= closeAt ||
        (await this.cycleClosedIn(
          transaction,
          current.salesCycleId,
          current.operatingSiteId,
          current.cycleStatus,
        ));
      if (changesComposition && cycleLocked && !allowCycleOverride) {
        throw new OperationsConflictError(
          'El período ya cerró: cambiar lo que se cocina en este pedido requiere autorización',
        );
      }
      if (
        (changesComposition || input.items !== undefined) &&
        current.status !== 'DRAFT' &&
        current.status !== 'CONFIRMED'
      ) {
        throw new OperationsConflictError(
          'Los platos y el comentario a la cocina sólo se pueden cambiar con el pedido en borrador o confirmado. La dirección, la entrega, el pago y las notas sí se pueden editar.',
        );
      }

      /*
       * Cambiar cliente (2026-10-31): un pedido cargado a nombre de otro —un "nn", un stock— pasa al
       * cliente real sin cancelarlo ni cargarlo de nuevo, así no se pierde lo que ya está en cocina.
       * Conserva platos, período, precio, cobro y ciudad; lo que cambia es a quién se entrega, así
       * que el domicilio sale del cliente nuevo. Mover de ciudad sigue siendo "Mover a otra ciudad".
       */
      const customerChanged =
        input.customerId !== undefined && input.customerId !== current.customerId;
      const customerId =
        customerChanged && input.customerId ? input.customerId : current.customerId;
      let addressId = input.deliveryAddressId;
      if (customerChanged) {
        if (current.status === 'CANCELLED')
          throw new OperationsConflictError('Un pedido cancelado no cambia de cliente');
        const [customer] = await transaction
          .select({ id: customers.id })
          .from(customers)
          .where(and(eq(customers.id, customerId), eq(customers.status, 'active')))
          .limit(1);
        if (!customer) throw new OperationsNotFoundError('No se encontró el cliente activo');

        if (addressId === undefined && input.deliveryAddress?.trim()) {
          addressId =
            (await this.addressForTypedDelivery(transaction, {
              customerId,
              line2: input.deliveryAddressLine2?.trim() || null,
              locationUrl: input.deliveryLocationUrl ?? null,
              operatingSiteId: current.operatingSiteId,
              writtenAddress: input.deliveryAddress.trim().replace(/\s+/g, ' '),
              zoneId: null,
            })) ?? null;
        } else if (addressId === undefined) {
          const [primary] = await transaction
            .select({ id: customerAddresses.id })
            .from(customerAddresses)
            .innerJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
            .where(
              and(
                eq(customerAddresses.customerId, customerId),
                eq(customerAddresses.active, true),
                eq(customerAddresses.primary, true),
                eq(geographicZones.operatingSiteId, current.operatingSiteId),
              ),
            )
            .limit(1);
          if (!primary)
            throw new OperationsConflictError(
              'El cliente nuevo no tiene domicilio en esta ciudad: elegí o escribí la dirección de entrega',
            );
          addressId = primary.id;
        }
      }

      const beforeSnapshot = await this.loadOrder(transaction, orderId);
      if (!beforeSnapshot) throw new Error('Order snapshot could not be loaded');
      const [latestRevision] = await transaction
        .select({ revision: orderRevisions.revision })
        .from(orderRevisions)
        .where(eq(orderRevisions.orderId, orderId))
        .orderBy(desc(orderRevisions.revision))
        .limit(1);
      await transaction.insert(orderRevisions).values({
        actorUserId: context.actorUserId,
        orderId,
        // Sin motivo escrito la revisión se guarda igual: qué cambió y quién lo cambió es lo que
        // hace falta para reconstruir el pedido; el motivo suma cuando alguien lo escribe.
        reason: input.reason ?? 'Sin motivo indicado',
        revision: (latestRevision?.revision ?? 0) + 1,
        snapshot: JSON.parse(JSON.stringify(beforeSnapshot)) as Record<string, unknown>,
      });

      // Con partes, el medio del pedido es el de todas: "Efectivo + Transferencia" (2026-11-17).
      const splitParts = input.paymentParts ?? null;
      const nextPayment = splitParts
        ? splitLabel(splitParts)
        : input.paymentExpectation === undefined
          ? current.paymentExpectation
          : await this.storedPayment(transaction, input.paymentExpectation);
      const noCharge = isNoCharge(nextPayment);
      const noChargeChanged = noCharge !== isNoCharge(current.paymentExpectation);
      const resolvedItems = input.items
        ? this.chargeFor(
            noCharge,
            await this.resolveOrderItems(
              transaction,
              current.menuId,
              input.items,
              current.operatingSiteId,
              { excludeOrderId: orderId },
            ),
          )
        : null;
      // Entrar o salir de "Sin pago" sin tocar los platos recalcula el precio de los que ya están.
      const repricedTotal =
        noChargeChanged && !resolvedItems
          ? await this.repriceOrder(
              transaction,
              { id: orderId, menuId: current.menuId, operatingSiteId: current.operatingSiteId },
              noCharge,
            )
          : undefined;
      const firstResolvedItem = resolvedItems?.[0];
      const resolvedTotal = resolvedItems
        ? calculateOrderTotal(resolvedItems.map(({ totalMinor }) => totalMinor))
        : undefined;
      if (resolvedItems && !firstResolvedItem) {
        throw new OperationsConflictError('El pedido necesita al menos un plato');
      }

      let deliveryAddress = input.deliveryAddress ?? current.deliveryAddress;
      let deliveryLocationUrl =
        input.deliveryLocationUrl === undefined
          ? current.deliveryLocationUrl
          : input.deliveryLocationUrl;
      let addressLine2: string | null | undefined = input.deliveryAddressLine2;
      let followedZone: string | undefined;
      if (addressId) {
        const [address] = await transaction
          .select({
            locationUrl: customerAddresses.locationUrl,
            operatingSiteId: geographicZones.operatingSiteId,
            unit: customerAddresses.unit,
            writtenAddress: customerAddresses.writtenAddress,
            zoneName: zoneLabelSql(),
          })
          .from(customerAddresses)
          .innerJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
          .where(
            and(
              eq(customerAddresses.id, addressId),
              eq(customerAddresses.customerId, customerId),
              eq(customerAddresses.active, true),
            ),
          )
          .limit(1);
        if (!address)
          throw new OperationsNotFoundError('No se encontró el domicilio activo del cliente');
        if (customerChanged && address.operatingSiteId !== current.operatingSiteId)
          throw new OperationsConflictError(
            'Ese domicilio es de otra ciudad: para cambiar de ciudad usá "Mover a otra ciudad"',
          );
        deliveryAddress = address.writtenAddress;
        if (input.deliveryLocationUrl === undefined) deliveryLocationUrl = address.locationUrl;
        // Con otro cliente, la línea 2 del domicilio viejo no sirve: va la del nuevo, salvo que se
        // haya escrito otra.
        if (customerChanged && addressLine2 === undefined) addressLine2 = address.unit;
        /*
         * Otro domicilio, en una ciudad donde la Zona del pedido es la del domicilio: la Zona sigue
         * al domicilio, salvo que se haya escrito a mano otra distinta de la del anterior.
         */
        if (
          input.deliveryDayText === undefined &&
          addressId !== current.deliveryAddressId &&
          (await this.getDeliverySettings(current.operatingSiteId, transaction))
            .orderZoneFromAddress
        ) {
          const previousZone = current.deliveryAddressId
            ? (
                await transaction
                  .select({ full: geographicZones.displayName, name: zoneLabelSql() })
                  .from(customerAddresses)
                  .innerJoin(
                    geographicZones,
                    eq(geographicZones.id, customerAddresses.geographicZoneId),
                  )
                  .where(eq(customerAddresses.id, current.deliveryAddressId))
                  .limit(1)
              )[0]
            : undefined;
          const written = current.deliveryDayText?.trim() ?? '';
          if (!written || written === previousZone?.name || written === previousZone?.full)
            followedZone = address.zoneName ?? undefined;
        }
      } else if (customerChanged && input.deliveryAddress?.trim()) {
        // Una dirección escrita que no se pudo ubicar en una zona: queda el texto, sin domicilio.
        deliveryAddress = input.deliveryAddress.trim();
        if (input.deliveryLocationUrl === undefined) deliveryLocationUrl = null;
        if (addressLine2 === undefined) addressLine2 = null;
      }

      const changes = {
        ...(firstResolvedItem && resolvedTotal !== undefined
          ? {
              currency: firstResolvedItem.currency,
              totalMinor: resolvedTotal,
            }
          : {}),
        ...(repricedTotal !== undefined ? { totalMinor: repricedTotal } : {}),
        // Lo que no se cobra no puede figurar cobrado.
        ...(noCharge && noChargeChanged ? { paidAt: null, paidByUserId: null } : {}),
        deliveryAddressSnapshot: deliveryAddress,
        ...(customerChanged ? { customerId } : {}),
        ...(addressId !== undefined ? { deliveryAddressId: addressId } : {}),
        ...(input.deliveryDate !== undefined ? { deliveryDate: input.deliveryDate } : {}),
        deliveryLocationUrlSnapshot: deliveryLocationUrl,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(addressLine2 !== undefined ? { deliveryAddressLine2: addressLine2 } : {}),
        ...(input.deliveryDayText !== undefined
          ? { deliveryDayText: input.deliveryDayText }
          : followedZone !== undefined
            ? { deliveryDayText: followedZone }
            : {}),
        ...(input.deliveryTimeSlot !== undefined
          ? { deliveryTimeSlot: input.deliveryTimeSlot }
          : {}),
        ...(input.paymentExpectation !== undefined || splitParts
          ? { paymentExpectation: nextPayment }
          : {}),
        updatedAt: new Date(),
      };
      if (resolvedItems) {
        await transaction.delete(orderItems).where(eq(orderItems.orderId, orderId));
        await this.persistOrderItems(transaction, orderId, resolvedItems);
      }
      if (input.dietaryInstructions !== undefined) {
        await transaction
          .delete(orderDietaryInstructions)
          .where(eq(orderDietaryInstructions.orderId, orderId));
        if (input.dietaryInstructions.length > 0) {
          await transaction
            .insert(orderDietaryInstructions)
            .values(input.dietaryInstructions.map((instruction) => ({ instruction, orderId })));
        }
      }
      await transaction.update(orders).set(changes).where(eq(orders.id, orderId));
      /*
       * El pago dividido (2026-11-17): partes nuevas; volver a un solo medio (o a "Sin pago") las
       * borra; un total distinto se lo lleva la última parte.
       */
      const finalTotal = resolvedTotal ?? repricedTotal ?? current.totalMinor;
      if (splitParts && !noCharge) {
        const resolved = resolveParts(splitParts, finalTotal);
        if ('error' in resolved) throw new OperationsConflictError(resolved.error);
        await savePaymentParts(transaction, orderId, resolved.parts, current);
      } else if (
        noCharge ||
        input.paymentParts === null ||
        (input.paymentExpectation !== undefined && nextPayment !== current.paymentExpectation)
      ) {
        await savePaymentParts(transaction, orderId, [], current);
      } else if (finalTotal !== current.totalMinor) {
        const problem = await rebalancePaymentParts(transaction, orderId, finalTotal);
        if (problem) throw new OperationsConflictError(problem);
      }
      // Con otra fecha, otro reparto.
      if (input.deliveryDate !== undefined) await assignOrderToRun(transaction, orderId);

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'order.updated',
        actor: auditActor(context),
        after: {
          changedFields: Object.keys(input).filter((key) => key !== 'reason'),
          customerId,
          deliveryAddressId: addressId ?? current.deliveryAddressId,
          totalMinor: resolvedTotal ?? repricedTotal ?? current.totalMinor,
        },
        before: {
          customerId: current.customerId,
          deliveryAddressId: current.deliveryAddressId,
          deliveryDate: current.deliveryDate,
          paymentExpectation: current.paymentExpectation,
          totalMinor: current.totalMinor,
        },
        correlationId: context.correlationId,
        entityId: orderId,
        entityType: 'order',
        metadata: {
          cycleOverride: changesComposition && cycleLocked && allowCycleOverride,
          reason: input.reason ?? null,
        },
        requestId: context.requestId,
        source: context.source,
      });
      await appendDomainEvent(transaction, {
        aggregateId: orderId,
        aggregateType: 'order',
        correlationId: context.correlationId,
        name: 'ORDER_UPDATED',
        payload: { orderId },
      });
    });
    return this.getOrder(orderId);
  }

  public async createPublicOrder(
    input: Omit<OrderInput, 'customerId' | 'operatingSiteId'> & {
      customer: CustomerInput;
      operatingSiteSlug: string;
    },
    context: OperationsContext,
  ) {
    return this.database
      .transaction(async (transaction) => {
        // A visitor picks the operation explicitly; it is never inferred from IP or domain (ADR-031).
        const [site] = await transaction
          .select({ id: operatingSites.id })
          .from(operatingSites)
          .where(
            and(eq(operatingSites.slug, input.operatingSiteSlug), eq(operatingSites.active, true)),
          )
          .limit(1);
        if (!site) throw new OperationsNotFoundError('La ciudad elegida no está disponible');

        const identityCandidates = [
          input.customer.email
            ? { type: 'email', value: normalizeCustomerIdentity('email', input.customer.email) }
            : null,
          input.customer.phone
            ? { type: 'phone', value: normalizeCustomerIdentity('phone', input.customer.phone) }
            : null,
          ...(input.customer.identities ?? []).map((identity) => ({
            type: identity.type.trim().toLowerCase(),
            value: normalizeCustomerIdentity(identity.type, identity.value),
          })),
        ].filter((identity) => identity !== null);
        const resolvedIds = new Set<string>();

        for (const identity of identityCandidates) {
          const [row] = await transaction
            .select({ customerId: customerIdentities.customerId })
            .from(customerIdentities)
            .where(
              and(
                eq(customerIdentities.type, identity.type),
                eq(customerIdentities.valueNormalized, identity.value),
                eq(customerIdentities.active, true),
              ),
            )
            .limit(1);
          if (row) resolvedIds.add(row.customerId);
        }
        if (resolvedIds.size > 1) {
          throw new OperationsConflictError(
            'Los datos de contacto indicados pertenecen a clientes distintos',
          );
        }

        const existingCustomerId = [...resolvedIds][0];
        const customer = existingCustomerId
          ? { id: existingCustomerId }
          : await this.createCustomerInTransaction(
              transaction,
              { ...input.customer, operatingSiteId: site.id },
              context,
            );

        // A returning customer ordering in a new city gains a membership there without losing the
        // one it already had: the CRM identity stays single and global.
        if (existingCustomerId) {
          await transaction
            .insert(customerOperatingSites)
            .values({ customerId: existingCustomerId, operatingSiteId: site.id })
            .onConflictDoNothing();
        }

        return this.createOrderInTransaction(
          transaction,
          {
            ...input,
            customerId: customer.id,
            initialStatus: 'CONFIRMED',
            operatingSiteId: site.id,
            requireFullComposition: true,
          },
          context,
        );
      })
      .catch(translateDatabaseConflict);
  }

  private async createOrderInTransaction(
    transaction: DatabaseTransaction,
    input: OrderInput,
    context: OperationsContext,
  ) {
    const [menu] = await transaction
      .select({
        closeAt: salesCycles.closeAt,
        salesCycleId: weeklyMenus.salesCycleId,
        status: weeklyMenus.status,
      })
      .from(weeklyMenus)
      .innerJoin(salesCycles, eq(salesCycles.id, weeklyMenus.salesCycleId))
      .where(eq(weeklyMenus.id, input.menuId))
      .limit(1);
    if (!menu) throw new OperationsNotFoundError('No se encontró el menú semanal');
    if (menu.status !== 'PUBLISHED')
      throw new OperationsConflictError('Para cargar pedidos hace falta un menú publicado');

    const [customer] = await transaction
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.id, input.customerId), eq(customers.status, 'active')))
      .limit(1);
    if (!customer) throw new OperationsNotFoundError('No se encontró el cliente activo');

    let deliveryAddress = input.deliveryAddress;
    let deliveryAddressLine2: string | null = input.deliveryAddressLine2?.trim() || null;
    let deliveryLocationUrl = input.deliveryLocationUrl;
    let geographicZoneId: string | null = null;
    let operatingSiteId: string | null = null;
    // El nombre de la zona del domicilio, por si la ciudad la usa como "Zona" del pedido.
    let addressZoneName: string | null = null;

    /**
     * An order with no `deliveryAddressId` is unroutable: `createRoute` joins stops through that
     * column, so it silently never appears in a route — and nothing on any screen says why. No
     * caller was ever sending it, which meant *every* order was in that state.
     *
     * Falling back to the customer's primary address is also the correct default by design: the
     * operation is supposed to be derived from the delivery zone (ADR-031), and that derivation
     * only happens when an address is linked. An explicit id still wins.
     */
    const explicitAddressId = input.deliveryAddressId;
    let resolvedAddressId = explicitAddressId;
    /*
     * La dirección escrita en el pedido queda en la ficha del cliente (2026-10-20).
     *
     * Antes vivía sólo en el pedido: el cliente quedaba sin domicilio, y el pedido se ataba a su
     * domicilio principal aunque se hubiera escrito otro, así que la ruta lo llevaba a la dirección
     * equivocada. Ahora, si el cliente ya tiene esa dirección, se usa; si no, se crea el domicilio con
     * la zona elegida o, si la ciudad tiene una sola, con ésa. Sin zona posible queda como antes y el
     * asistente de ubicaciones la pide.
     */
    if (!resolvedAddressId && deliveryAddress.trim()) {
      resolvedAddressId = await this.addressForTypedDelivery(transaction, {
        customerId: input.customerId,
        line2: input.deliveryAddressLine2?.trim() || null,
        locationUrl: input.deliveryLocationUrl ?? null,
        operatingSiteId: input.operatingSiteId ?? null,
        writtenAddress: deliveryAddress.trim().replace(/\s+/g, ' '),
        zoneId: input.geographicZoneId ?? null,
      });
    }
    if (!resolvedAddressId) {
      const [primary] = await transaction
        .select({ id: customerAddresses.id })
        .from(customerAddresses)
        .where(
          and(
            eq(customerAddresses.customerId, input.customerId),
            eq(customerAddresses.active, true),
            eq(customerAddresses.primary, true),
          ),
        )
        .limit(1);
      resolvedAddressId = primary?.id;
    }
    input = { ...input, deliveryAddressId: resolvedAddressId };

    if (input.deliveryAddressId) {
      const [address] = await transaction
        .select({
          geographicZoneId: customerAddresses.geographicZoneId,
          locationUrl: customerAddresses.locationUrl,
          operatingSiteId: geographicZones.operatingSiteId,
          unit: customerAddresses.unit,
          writtenAddress: customerAddresses.writtenAddress,
          zoneName: zoneLabelSql(),
        })
        .from(customerAddresses)
        .innerJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
        .where(
          and(
            eq(customerAddresses.id, input.deliveryAddressId),
            eq(customerAddresses.customerId, input.customerId),
            eq(customerAddresses.active, true),
          ),
        )
        .limit(1);
      if (!address)
        throw new OperationsNotFoundError('No se encontró el domicilio activo del cliente');
      // Only an explicitly chosen address rewrites what the order says it is delivering to. When
      // the id was inferred above, the operator may have typed a one-off address on purpose —
      // linking it for routing must not silently replace their text with the stored one.
      if (explicitAddressId || !deliveryAddress.trim()) {
        deliveryAddress = address.writtenAddress;
        // La línea 2 escrita para este pedido gana; si no se escribió, va la del domicilio.
        deliveryAddressLine2 ??= address.unit;
      }
      deliveryLocationUrl = address.locationUrl ?? deliveryLocationUrl;
      // The operation is derived from the delivery zone; it is never chosen by the operator.
      geographicZoneId = address.geographicZoneId;
      operatingSiteId = address.operatingSiteId;
      addressZoneName = address.zoneName;
    }

    // Without a stored address the order still needs an operation, so the caller's active scope
    // supplies it. A global scope cannot create: mutations always require a concrete operation.
    operatingSiteId ??= input.operatingSiteId ?? null;
    if (!operatingSiteId)
      throw new OperationsConflictError(
        'Un pedido necesita una operación: elegí una ciudad o un domicilio con zona asignada',
      );

    /*
     * El día de reparto lo deciden el período y la ciudad, no quien llama: el que se pidió, si es uno
     * de los días de reparto de la ciudad desde el cierre (en hora de la operación); si no, el de
     * siempre de la ciudad. Sin días configurados es el del cierre, como antes. Antes cada pantalla
     * lo calculaba a su manera, y un cálculo en UTC corría un día los pedidos de un cierre de noche.
     */
    const deliverySettings = await this.getDeliverySettings(operatingSiteId, transaction);
    const deliveryDate = input.deliveryDateIsCustom
      ? input.deliveryDate
      : resolveDeliveryDate(
          deliveryOptions(
            await this.siteCloseAt(transaction, menu.salesCycleId, operatingSiteId, menu.closeAt),
            deliverySettings.weekdays,
          ),
          input.deliveryDate,
          deliverySettings.defaultWeekday,
        );

    const splitParts = input.paymentParts?.length ? input.paymentParts : null;
    // Con partes, el medio del pedido es el de todas: "Efectivo + Transferencia" (2026-11-17).
    const paymentExpectation = splitParts
      ? splitLabel(splitParts)
      : await this.storedPayment(transaction, input.paymentExpectation);
    const noCharge = isNoCharge(paymentExpectation);
    // Sólo lo carga el equipo: no se le ofrece al cliente, y mandarlo a mano no regala el pedido.
    if (noCharge && input.source === 'web')
      throw new OperationsConflictError('Ese medio de pago no está disponible.');
    const resolvedItems = this.chargeFor(
      noCharge,
      await this.resolveOrderItems(transaction, input.menuId, input.items, operatingSiteId, {
        requireFullComposition: input.requireFullComposition ?? false,
      }),
    );
    const currency = resolvedItems[0]?.currency;
    if (!currency) throw new OperationsConflictError('El pedido necesita al menos un plato');
    if (input.source === 'opportunity_sale') {
      await this.assertOpportunitySaleAvailability(
        transaction,
        menu.salesCycleId,
        operatingSiteId ?? null,
        resolvedItems,
      );
    }
    const initialStatus = input.initialStatus ?? 'DRAFT';
    const [createdOrder] = await transaction
      .insert(orders)
      .values({
        currency,
        customerId: input.customerId,
        deliveryAddressId: input.deliveryAddressId,
        deliveryAddressSnapshot: deliveryAddress,
        deliveryDate,
        deliveryLocationUrlSnapshot: deliveryLocationUrl,
        geographicZoneId,
        importKey: input.importKey,
        notes: input.notes,
        deliveryAddressLine2,
        /*
         * La "Zona" escrita gana. Sin escribir, en una ciudad donde la Zona del pedido es la del
         * domicilio (Valle, Mendoza), va la zona del domicilio: así se ve en la lista y el Excel
         * también en lo que entra por el importador (2026-11-18).
         */
        deliveryDayText: input.deliveryDayText?.trim()
          ? input.deliveryDayText
          : deliverySettings.orderZoneFromAddress
            ? addressZoneName
            : (input.deliveryDayText ?? null),
        deliveryTimeSlot: input.deliveryTimeSlot ?? null,
        operatingSiteId,
        paymentExpectation,
        publicNumber: await this.nextPublicNumber(transaction, operatingSiteId),
        salesCycleId: menu.salesCycleId,
        source: input.source,
        status: initialStatus,
        totalMinor: calculateOrderTotal(resolvedItems.map(({ totalMinor }) => totalMinor)),
        weeklyMenuId: input.menuId,
      })
      .returning({ id: orders.id });
    if (!createdOrder) throw new Error('Order creation did not return a row');
    if (splitParts) {
      const resolved = resolveParts(
        splitParts,
        calculateOrderTotal(resolvedItems.map(({ totalMinor }) => totalMinor)),
      );
      if ('error' in resolved) throw new OperationsConflictError(resolved.error);
      await savePaymentParts(transaction, createdOrder.id, resolved.parts, {
        paidAt: null,
        paidByUserId: null,
      });
    }
    // Entra al reparto de su fecha en su ciudad; si no hay ninguno, se crea (DELIVERY_RUNS_PLAN.md).
    await assignOrderToRun(transaction, createdOrder.id);

    await this.persistOrderItems(transaction, createdOrder.id, resolvedItems);
    if (input.dietaryInstructions.length > 0) {
      await transaction.insert(orderDietaryInstructions).values(
        input.dietaryInstructions.map((instruction) => ({
          instruction,
          orderId: createdOrder.id,
        })),
      );
    }
    await transaction.insert(orderStatusHistory).values({
      actorUserId: context.actorUserId,
      orderId: createdOrder.id,
      toStatus: initialStatus,
    });

    const audit = new AuditService(new PostgresAuditSink(transaction));
    await audit.record({
      action: 'order.created',
      actor: auditActor(context),
      after: { status: initialStatus },
      correlationId: context.correlationId,
      entityId: createdOrder.id,
      entityType: 'order',
      metadata: { salesCycleId: menu.salesCycleId, source: input.source },
      requestId: context.requestId,
      source: context.source,
    });
    await appendDomainEvent(transaction, {
      aggregateId: createdOrder.id,
      aggregateType: 'order',
      correlationId: context.correlationId,
      name: initialStatus === 'CONFIRMED' ? 'ORDER_CONFIRMED' : 'ORDER_CREATED',
      payload: { orderId: createdOrder.id, salesCycleId: menu.salesCycleId },
    });

    const order = await this.loadOrder(transaction, createdOrder.id);
    if (!order) throw new Error('Created order could not be reloaded');
    return order;
  }

  /**
   * Cómo se guarda el medio de pago: "Sin pago" siempre por código, venga el código o el nombre, para
   * reconocerlo aunque después se cambie el nombre. El resto, como llegó.
   */
  private async storedPayment(transaction: DatabaseTransaction, value: string): Promise<string> {
    if (isNoCharge(value)) return NO_CHARGE_PAYMENT_CODE;
    const [method] = await transaction
      .select({ displayName: paymentMethods.displayName })
      .from(paymentMethods)
      .where(eq(paymentMethods.code, NO_CHARGE_PAYMENT_CODE))
      .limit(1);
    return method && method.displayName.trim().toLowerCase() === value.trim().toLowerCase()
      ? NO_CHARGE_PAYMENT_CODE
      : value;
  }

  /** "Sin pago": cada renglón en 0, sin importar el precio del menú ni lo que mande el formulario. */
  private chargeFor(noCharge: boolean, items: ResolvedOrderItem[]): ResolvedOrderItem[] {
    return noCharge ? items.map((item) => ({ ...item, totalMinor: 0, unitPriceMinor: 0 })) : items;
  }

  /**
   * Los precios de los renglones de un pedido al entrar o salir de "Sin pago". Sólo cambia la plata:
   * los renglones son los mismos, así que lo que ya está en cocina no se entera. Devuelve el total.
   */
  private async repriceOrder(
    transaction: DatabaseTransaction,
    order: { id: string; menuId: string; operatingSiteId: string | null },
    noCharge: boolean,
  ): Promise<number> {
    const items = await transaction
      .select({
        id: orderItems.id,
        offeringId: orderItems.offeringId,
        quantityUnits: orderItems.quantityUnits,
        stockLotId: orderItems.stockLotId,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id))
      .orderBy(orderItems.createdAt, orderItems.id);
    if (noCharge) {
      await transaction
        .update(orderItems)
        .set({ totalMinor: 0, unitPriceMinor: 0 })
        .where(eq(orderItems.orderId, order.id));
      return 0;
    }
    const selections =
      items.length > 0
        ? await transaction
            .select({
              dishName: orderItemSelections.dishNameSnapshot,
              familyName: orderItemSelections.sourceFamilySnapshot,
              orderItemId: orderItemSelections.orderItemId,
            })
            .from(orderItemSelections)
            .where(
              inArray(
                orderItemSelections.orderItemId,
                items.map((item) => item.id),
              ),
            )
            .orderBy(asc(orderItemSelections.slot))
        : [];
    const priced = await this.resolveOrderItems(
      transaction,
      order.menuId,
      items.map((item) => {
        if (!item.offeringId)
          throw new OperationsConflictError(
            'Ese menú ya no está publicado: no se puede calcular el precio de este pedido.',
          );
        const own = selections.filter((selection) => selection.orderItemId === item.id);
        return {
          offeringId: item.offeringId,
          quantityUnits: item.quantityUnits,
          ...(item.stockLotId ? { stockLotId: item.stockLotId } : {}),
          ...(own.length === 0
            ? {}
            : own.every((selection) => selection.familyName)
              ? {
                  selectedDishes: own.map((selection) => ({
                    dishName: selection.dishName,
                    familyName: selection.familyName ?? '',
                  })),
                }
              : { selectedDishNames: own.map((selection) => selection.dishName) }),
        };
      }),
      order.operatingSiteId,
      { excludeOrderId: order.id },
    );
    for (const [index, item] of items.entries()) {
      const price = priced[index];
      if (!price) throw new Error('Repricing lost an order item');
      await transaction
        .update(orderItems)
        .set({ totalMinor: price.totalMinor, unitPriceMinor: price.unitPriceMinor })
        .where(eq(orderItems.id, item.id));
    }
    return calculateOrderTotal(priced.map(({ totalMinor }) => totalMinor));
  }

  private async resolveOrderItems(
    transaction: DatabaseTransaction,
    menuId: string,
    items: readonly {
      offeringId: string;
      quantityUnits: number;
      selectedDishNames?: readonly string[] | undefined;
      selectedDishes?: readonly { dishName: string; familyName: string }[] | undefined;
      stockLotId?: string | undefined;
    }[],
    /** De dónde sale la regla del Intuitivo: cuántos platos admite y cómo se cobra el exceso. */
    operatingSiteId: string | null,
    /**
     * `excludeOrderId`, al editar un pedido: sus propias viandas del lote no cuentan como vendidas.
     * `requireFullComposition`: un Intuitivo no puede llevar menos platos que los del tamaño.
     */
    options: { excludeOrderId?: string; requireFullComposition?: boolean } = {},
  ): Promise<ResolvedOrderItem[]> {
    const usedFromLot = new Map<string, number>();
    if (items.length === 0)
      throw new OperationsConflictError('El pedido necesita al menos un plato');
    const resolvedItems: ResolvedOrderItem[] = [];
    // The composable variety is the same for every line, so it is resolved once instead of per item.
    const composableFamilyName = await this.composableFamilyName(transaction);
    // Una sola lectura para todo el pedido: la regla es de la ciudad, no del renglón.
    const { rule } = await this.intuitivoRuleForSite(transaction, operatingSiteId);

    for (const item of items) {
      const [offering] = await transaction
        .select({
          familyName: productFamilies.displayName,
          id: weeklyMenuOfferings.id,
          mealsPerUnit: productVariants.mealsPerUnit,
          overrideCurrency: weeklyMenuOfferings.currency,
          // A per-variety amount is a deliberate exception; the menu's per-size list is the norm.
          overridePriceMinor: weeklyMenuOfferings.unitPriceMinor,
          productSizeId: productVariants.productSizeId,
          productVariantId: productVariants.id,
          sizeCurrency: weeklyMenuPrices.currency,
          sizePriceMinor: weeklyMenuPrices.unitPriceMinor,
          variantName: productVariants.displayName,
        })
        .from(weeklyMenuOfferings)
        .innerJoin(productVariants, eq(productVariants.id, weeklyMenuOfferings.productVariantId))
        .innerJoin(productFamilies, eq(productFamilies.id, productVariants.productFamilyId))
        .leftJoin(
          weeklyMenuPrices,
          and(
            eq(weeklyMenuPrices.weeklyMenuId, weeklyMenuOfferings.weeklyMenuId),
            eq(weeklyMenuPrices.productSizeId, productVariants.productSizeId),
          ),
        )
        .where(
          and(
            eq(weeklyMenuOfferings.id, item.offeringId),
            eq(weeklyMenuOfferings.weeklyMenuId, menuId),
            eq(weeklyMenuOfferings.active, true),
          ),
        )
        .limit(1);
      if (!offering)
        throw new OperationsNotFoundError('No se encontró esa opción en el menú publicado');

      const unitPriceMinor = offering.overridePriceMinor ?? offering.sizePriceMinor;
      if (unitPriceMinor === null)
        throw new OperationsConflictError(
          'El menú no tiene precio para ese tamaño y la opción no define uno propio',
        );
      const currency =
        offering.overridePriceMinor === null ? offering.sizeCurrency : offering.overrideCurrency;

      /*
       * Un Intuitivo del stock (2026-10-25): uno cancelado después de cocinarse. Lleva los platos
       * del lote, tal cual, aunque no estén en el menú de esta semana; se cobra como un Intuitivo
       * de esos platos con la regla de hoy. No se cocina ni se etiqueta.
       */
      if (item.stockLotId && offering.familyName === composableFamilyName) {
        const lot = await this.sellableLot(
          transaction,
          item.stockLotId,
          options.excludeOrderId,
          operatingSiteId,
        );
        const dishes = lot.dishSelections ?? [];
        if (dishes.length === 0)
          throw new OperationsConflictError('Ese stock no es de un Intuitivo.');
        if (!sameSize(lot.variantName, offering.variantName))
          throw new OperationsConflictError('El stock elegido no es de ese tamaño.');
        const wanted = (usedFromLot.get(lot.id) ?? 0) + item.quantityUnits;
        if (wanted > lot.available)
          throw new OperationsConflictError(`Ese Intuitivo de ${lot.cycleAlias} ya se vendió.`);
        usedFromLot.set(lot.id, wanted);
        const price = intuitivoUnitPriceMinor({
          baseDishes: offering.mealsPerUnit,
          basePriceMinor: unitPriceMinor,
          dishes: dishes.length,
          rule,
        });
        resolvedItems.push({
          currency: currency ?? 'ARS',
          dishSelections: dishes.map((dish) => dish.dishName),
          dishSources: dishes.map((dish) => ({
            familyName: dish.familyName,
            menuItemId: null,
            slot: dish.slot,
          })),
          offeringId: offering.id,
          productNameSnapshot: offering.familyName,
          productVariantId: offering.productVariantId,
          quantityUnits: item.quantityUnits,
          stockLotId: lot.id,
          totalMinor: calculateLineTotal(item.quantityUnits, price),
          unitPriceMinor: price,
          variantSnapshot: offering.variantName,
        });
        continue;
      }

      const baseDishes = await transaction
        .select({ dishName: weeklyMenuItems.dishName })
        .from(weeklyMenuItems)
        .where(eq(weeklyMenuItems.offeringId, offering.id))
        .orderBy(asc(weeklyMenuItems.slot));
      // The composable universe is every dish published this week for the same size, matched by
      // size id rather than by the variant's display name.
      const sizeUniverse = await transaction
        .select({
          dishName: weeklyMenuItems.dishName,
          familyKind: productFamilies.kind,
          familyName: productFamilies.displayName,
          id: weeklyMenuItems.id,
          slot: weeklyMenuItems.slot,
        })
        .from(weeklyMenuItems)
        .innerJoin(weeklyMenuOfferings, eq(weeklyMenuOfferings.id, weeklyMenuItems.offeringId))
        .innerJoin(productVariants, eq(productVariants.id, weeklyMenuOfferings.productVariantId))
        .innerJoin(productFamilies, eq(productFamilies.id, productVariants.productFamilyId))
        .where(
          and(
            eq(weeklyMenuOfferings.weeklyMenuId, menuId),
            eq(productVariants.productSizeId, offering.productSizeId),
          ),
        )
        .orderBy(asc(weeklyMenuItems.slot));
      /*
       * Cada plato elegido es "el plato N del menú X" (DISH_IDENTITY_AND_DEBTORS_PLAN.md).
       *
       * Con el menú, se busca ese plato en ese menú y tiene que estar. Con sólo el nombre (el
       * importador, la IA), se ubica si está en un único menú; si está en dos, queda sin origen en
       * vez de adivinar.
       */
      // El origen es siempre un menú fijo: los platos cargados en el propio Intuitivo no cuentan.
      const fixedUniverse = sizeUniverse.filter((entry) => entry.familyKind !== 'COMPOSABLE');
      const selectedNames =
        item.selectedDishes?.map((dish) => dish.dishName) ?? item.selectedDishNames;
      const sources = item.selectedDishes
        ? item.selectedDishes.map((dish) => {
            const found = fixedUniverse.find(
              (entry) => entry.familyName === dish.familyName && entry.dishName === dish.dishName,
            );
            if (!found)
              throw new OperationsConflictError(
                `"${dish.dishName}" no está en el menú ${dish.familyName} de esta semana`,
              );
            return { familyName: found.familyName, menuItemId: found.id, slot: found.slot };
          })
        : (item.selectedDishNames ?? []).map((dishName) => {
            const matches = fixedUniverse.filter((entry) => entry.dishName === dishName);
            const families = new Set(matches.map((entry) => entry.familyName));
            const first = matches[0];
            return families.size === 1 && first
              ? { familyName: first.familyName, menuItemId: first.id, slot: first.slot }
              : null;
          });
      const composition = resolveOrderComposition({
        // Sólo un Intuitivo: una variedad fija con platos propios sigue llevando los del tamaño.
        allowFewerDishes:
          !options.requireFullComposition && offering.familyName === composableFamilyName,
        allowedDishes: new Set(sizeUniverse.map(({ dishName }) => dishName)),
        baseDishes: baseDishes.map(({ dishName }) => dishName),
        composableFamilyName,
        familyName: offering.familyName,
        // Sin máximo de platos por menú (2026-11-17): era 15 por ciudad.
        maxDishes: null,
        mealsPerUnit: offering.mealsPerUnit,
        ...(selectedNames ? { selectedDishes: selectedNames } : {}),
      });

      /*
       * El precio del menú, salvo que se hayan elegido más o menos platos que los del tamaño.
       *
       * Se calcula sobre la composición resuelta y no sobre lo que vino en el pedido: una
       * composición igual a la base se guarda vacía, y contarla como cero platos habría
       * cobrado de menos justamente al pedido más común.
       */
      const platosElegidos = selectedNames?.length ?? offering.mealsPerUnit;
      const unitPriceConPlatos = intuitivoUnitPriceMinor({
        baseDishes: offering.mealsPerUnit,
        basePriceMinor: unitPriceMinor,
        dishes: platosElegidos,
        rule,
      });

      /*
       * Del stock de un período anterior (STOCK_LOTS_PLAN.md): la vianda ya está cocinada. Tiene
       * que ser de la misma variedad y tamaño que la opción elegida (de ahí sale el precio, el
       * normal de esta semana), de la ciudad del pedido, no vencida, y que alcance lo que queda.
       */
      let stockLotId: string | null = null;
      if (item.stockLotId) {
        const lot = await this.sellableLot(
          transaction,
          item.stockLotId,
          options.excludeOrderId,
          operatingSiteId,
        );
        if (
          (lot.dishSelections?.length ?? 0) > 0 ||
          !sameFamily(lot.familyName, offering.familyName) ||
          !sameSize(lot.variantName, offering.variantName)
        )
          throw new OperationsConflictError('El stock elegido no es de esa variedad y tamaño.');
        const wanted = (usedFromLot.get(lot.id) ?? 0) + item.quantityUnits;
        if (wanted > lot.available)
          throw new OperationsConflictError(
            `Del stock de ${lot.familyName} ${lot.variantName} de ${lot.cycleAlias} ${lot.available === 1 ? 'queda 1' : `quedan ${String(lot.available)}`}.`,
          );
        usedFromLot.set(lot.id, wanted);
        stockLotId = lot.id;
      }

      resolvedItems.push({
        currency: currency ?? 'ARS',
        dishSelections: composition.dishSelections,
        // Una composición igual a la base se guarda vacía: sin platos, no hay orígenes.
        dishSources: composition.dishSelections.length > 0 ? sources : [],
        offeringId: offering.id,
        productNameSnapshot: composition.productNameSnapshot,
        productVariantId: offering.productVariantId,
        quantityUnits: item.quantityUnits,
        stockLotId,
        totalMinor: calculateLineTotal(item.quantityUnits, unitPriceConPlatos),
        unitPriceMinor: unitPriceConPlatos,
        variantSnapshot: offering.variantName,
      });
    }

    const currency = resolvedItems[0]?.currency;
    if (!currency || resolvedItems.some((item) => item.currency !== currency)) {
      throw new OperationsConflictError('Todos los ítems del pedido deben usar la misma moneda');
    }
    return resolvedItems;
  }

  private async persistOrderItems(
    transaction: DatabaseTransaction,
    orderId: string,
    items: readonly ResolvedOrderItem[],
  ) {
    for (const item of items) {
      const [createdItem] = await transaction
        .insert(orderItems)
        .values({
          offeringId: item.offeringId,
          orderId,
          productNameSnapshot: item.productNameSnapshot,
          productVariantId: item.productVariantId,
          quantityUnits: item.quantityUnits,
          stockLotId: item.stockLotId,
          totalMinor: item.totalMinor,
          unitPriceMinor: item.unitPriceMinor,
          variantSnapshot: item.variantSnapshot,
        })
        .returning({ id: orderItems.id });
      if (!createdItem) throw new Error('Order item creation did not return a row');
      if (item.dishSelections.length > 0) {
        await transaction.insert(orderItemSelections).values(
          item.dishSelections.map((dishNameSnapshot, index) => {
            const source = item.dishSources[index] ?? null;
            return {
              dishNameSnapshot,
              orderItemId: createdItem.id,
              slot: index + 1,
              sourceFamilySnapshot: source?.familyName ?? null,
              sourceMenuItemId: source?.menuItemId ?? null,
              sourceSlot: source?.slot ?? null,
            };
          }),
        );
      }
    }
  }

  /**
   * "Por cobrar" (DISH_IDENTITY_AND_DEBTORS_PLAN.md, fase 4): los pedidos de períodos cerrados que
   * no están cancelados ni cobrados, agrupados por cliente.
   *
   * Es una vista y no una copia: cobrar el pedido (en Pedidos o acá) lo saca solo, y no hay dos
   * registros que puedan contradecirse. "Pasa al cerrar el período" se cumple sin mover nada.
   */
  public async listReceivables(input: {
    customerId?: string | undefined;
    /** Sólo lo de ese período, esté cerrado o no (para su informe). */
    cycleId?: string | undefined;
    operatingSiteId?: string | null | undefined;
    /** `upcoming`: lo sin cobrar que todavía no es deuda (el período en curso). */
    stage?: 'due' | 'upcoming' | undefined;
  }) {
    const rows = await this.database
      .select({
        addressLine1: orders.deliveryAddressSnapshot,
        addressLine2: orders.deliveryAddressLine2,
        createdAt: orders.createdAt,
        currency: orders.currency,
        customerDisplayName: customers.displayName,
        customerId: customers.id,
        cycleAlias: salesCycles.alias,
        cycleCloseAt: salesCycles.closeAt,
        cycleId: orders.salesCycleId,
        deliveryDate: orders.deliveryDate,
        deliveryTimeSlot: orders.deliveryTimeSlot,
        id: orders.id,
        notes: orders.notes,
        orderTotalMinor: orders.totalMinor,
        paymentExpectation: orders.paymentExpectation,
        publicNumber: orders.publicNumber,
        siteName: operatingSites.displayName,
        source: orders.source,
        status: orders.status,
        zoneName: zoneLabelSql(),
        totalMinor: sql<number>`${owedMinorSql()}::int`,
      })
      .from(orders)
      .innerJoin(salesCycles, eq(salesCycles.id, orders.salesCycleId))
      .innerJoin(customers, eq(customers.id, orders.customerId))
      // De qué ciudad y zona es (2026-12-05): con "Todas las ciudades" no había cómo saberlo.
      .innerJoin(operatingSites, eq(operatingSites.id, orders.operatingSiteId))
      .leftJoin(geographicZones, eq(geographicZones.id, orders.geographicZoneId))
      .where(
        and(
          /*
           * Una sola definición (NO_COBRADOS_PLAN.md §3.1): sin borradores, sin Stock, sin lo dado
           * de baja, desde el período de corte. El informe de un período pide lo de ese período,
           * esté cerrado o no, con el mismo criterio de qué se debe.
           */
          input.cycleId
            ? and(eq(orders.salesCycleId, input.cycleId), owingSql())
            : input.stage === 'upcoming'
              ? upcomingSql()
              : receivableSql(),
          ...(input.operatingSiteId ? [eq(orders.operatingSiteId, input.operatingSiteId)] : []),
          ...(input.customerId ? [eq(orders.customerId, input.customerId)] : []),
        ),
      )
      .orderBy(asc(orders.deliveryDate), asc(orders.publicNumber));

    const items = rows.length
      ? await this.database
          .select({
            orderId: orderItems.orderId,
            productName: orderItems.productNameSnapshot,
            quantityUnits: orderItems.quantityUnits,
            variantName: orderItems.variantSnapshot,
          })
          .from(orderItems)
          .where(
            inArray(
              orderItems.orderId,
              rows.map((row) => row.id),
            ),
          )
      : [];

    // El contacto viaja con la deuda: lo siguiente que se hace es escribirle.
    const contactRows = rows.length
      ? await this.database
          .select({
            customerId: customerIdentities.customerId,
            type: customerIdentities.type,
            value: customerIdentities.valueDisplay,
          })
          .from(customerIdentities)
          .where(
            and(
              inArray(customerIdentities.customerId, [
                ...new Set(rows.map((row) => row.customerId)),
              ]),
              eq(customerIdentities.active, true),
            ),
          )
      : [];
    const contactFor = (customerId: string, type: string) =>
      contactRows.find((row) => row.customerId === customerId && row.type === type)?.value ?? null;

    type ReceivableOrder = {
      addressLine1: string;
      addressLine2: string | null;
      createdAt: Date;
      currency: string;
      cycleAlias: string;
      cycleCloseAt: Date;
      cycleId: string;
      deliveryDate: string;
      deliveryTimeSlot: string | null;
      id: string;
      items: string;
      notes: string | null;
      /** El total del pedido; `totalMinor` es lo que falta (un pago dividido puede estar a medias). */
      orderTotalMinor: number;
      paymentExpectation: string;
      publicNumber: string;
      siteName: string;
      source: string;
      status: string;
      totalMinor: number;
      /** Cuántas viandas lleva. */
      units: number;
      zoneName: string | null;
    };
    const byCustomer = new Map<
      string,
      {
        customer: {
          displayName: string;
          email: string | null;
          id: string;
          phone: string | null;
          whatsapp: string | null;
        };
        orders: ReceivableOrder[];
        totalMinor: number;
      }
    >();
    for (const row of rows) {
      const entry = byCustomer.get(row.customerId) ?? {
        customer: {
          displayName: row.customerDisplayName,
          email: contactFor(row.customerId, 'email'),
          id: row.customerId,
          phone: contactFor(row.customerId, 'phone'),
          whatsapp: contactFor(row.customerId, 'whatsapp'),
        },
        orders: [] as ReceivableOrder[],
        totalMinor: 0,
      };
      const orderItemsOf = items.filter((item) => item.orderId === row.id);
      entry.orders.push({
        addressLine1: row.addressLine1,
        addressLine2: row.addressLine2,
        createdAt: row.createdAt,
        currency: row.currency,
        cycleAlias: row.cycleAlias,
        cycleCloseAt: row.cycleCloseAt,
        cycleId: row.cycleId,
        deliveryDate: row.deliveryDate,
        deliveryTimeSlot: row.deliveryTimeSlot,
        id: row.id,
        items: orderItemsOf
          .map((item) => `${item.productName} ${item.variantName} × ${String(item.quantityUnits)}`)
          .join(', '),
        notes: row.notes,
        orderTotalMinor: row.orderTotalMinor,
        paymentExpectation: row.paymentExpectation,
        publicNumber: row.publicNumber,
        siteName: row.siteName,
        source: row.source,
        status: row.status,
        totalMinor: Number(row.totalMinor),
        units: orderItemsOf.reduce((sum, item) => sum + item.quantityUnits, 0),
        zoneName: row.zoneName,
      });
      entry.totalMinor += Number(row.totalMinor);
      byCustomer.set(row.customerId, entry);
    }
    return {
      items: [...byCustomer.values()].map((entry) => ({
        ...entry,
        // La deuda más vieja: desde cuándo se le debe.
        oldestDeliveryDate: entry.orders[0]?.deliveryDate ?? null,
      })),
    };
  }

  /**
   * Los pedidos que alcanza una baja (NO_COBRADOS_PLAN.md §3.2): lo que se debe, sin mirar la fecha
   * de corte (también se puede dar de baja lo que el corte ya esconde). Por cliente, período o
   * "hasta un período", sólo lo de períodos cerrados y con la entrega pasada (lo mismo que Morosos); un pedido elegido a mano, el que sea.
   */
  private async writeoffTargets(
    database: Database,
    input: {
      customerId?: string | undefined;
      cycleId?: string | undefined;
      operatingSiteId?: string | null | undefined;
      orderIds?: readonly string[] | undefined;
      upToCycleId?: string | undefined;
    },
  ) {
    const upTo = input.upToCycleId
      ? await database
          .select({ openAt: salesCycles.openAt })
          .from(salesCycles)
          .where(eq(salesCycles.id, input.upToCycleId))
          .limit(1)
          .then(([row]) => row)
      : null;
    if (input.upToCycleId && !upTo) throw new OperationsNotFoundError('No se encontró el período');
    return database
      .select({
        customerId: orders.customerId,
        id: orders.id,
        owedMinor: sql<number>`${owedMinorSql()}::int`,
        publicNumber: orders.publicNumber,
      })
      .from(orders)
      .innerJoin(salesCycles, eq(salesCycles.id, orders.salesCycleId))
      .where(
        and(
          owingSql(),
          input.orderIds ? inArray(orders.id, [...input.orderIds]) : closedAndDeliveredSql(),
          input.customerId ? eq(orders.customerId, input.customerId) : undefined,
          input.cycleId ? eq(orders.salesCycleId, input.cycleId) : undefined,
          upTo ? lte(salesCycles.openAt, upTo.openAt) : undefined,
          input.operatingSiteId ? eq(orders.operatingSiteId, input.operatingSiteId) : undefined,
        ),
      );
  }

  /**
   * Dar de baja deudas sin tocar los pedidos: ni `paid_at`, ni el total, ni el medio de pago. Las
   * ventas, lo cobrado y los informes quedan igual; sólo dejan de figurar como no cobrados. Con
   * `preview`, cuenta y no guarda. Cada pedido queda en la auditoría con el motivo.
   */
  public async writeOffReceivables(
    input: {
      customerId?: string | undefined;
      cycleId?: string | undefined;
      note?: string | undefined;
      operatingSiteId?: string | null | undefined;
      orderIds?: readonly string[] | undefined;
      preview?: boolean | undefined;
      reasonId: string;
      upToCycleId?: string | undefined;
    },
    context: OperationsContext,
  ) {
    const [reason] = await this.database
      .select({ active: receivableWriteoffReasons.active, label: receivableWriteoffReasons.label })
      .from(receivableWriteoffReasons)
      .where(eq(receivableWriteoffReasons.id, input.reasonId))
      .limit(1);
    if (!reason || !reason.active) throw new OperationsNotFoundError('Elegí un motivo de la lista');
    const targets = await this.writeoffTargets(this.database, input);
    const result = {
      customers: new Set(targets.map((row) => row.customerId)).size,
      orders: targets.length,
      preview: Boolean(input.preview),
      totalMinor: targets.reduce((sum, row) => sum + Number(row.owedMinor), 0),
    };
    if (input.preview || targets.length === 0) return result;
    const note = input.note?.trim() || null;
    await this.database.transaction(async (transaction) => {
      await transaction
        .insert(receivableWriteoffs)
        .values(
          targets.map((row) => ({
            createdByUserId: context.actorUserId ?? null,
            note,
            orderId: row.id,
            reason: reason.label,
            reasonId: input.reasonId,
          })),
        )
        .onConflictDoNothing();
      const audit = new AuditService(new PostgresAuditSink(transaction));
      for (const row of targets) {
        await audit.record({
          action: 'receivable.written_off',
          actor: auditActor(context),
          after: { note, owedMinor: Number(row.owedMinor), reason: reason.label },
          before: null,
          correlationId: context.correlationId,
          entityId: row.id,
          entityType: 'order',
          metadata: { publicNumber: row.publicNumber },
          requestId: context.requestId,
          source: context.source,
        });
      }
    });
    return result;
  }

  /** Volver una deuda dada de baja a Por cobrar. */
  public async restoreReceivable(orderId: string, context: OperationsContext) {
    await this.database.transaction(async (transaction) => {
      const [removed] = await transaction
        .delete(receivableWriteoffs)
        .where(eq(receivableWriteoffs.orderId, orderId))
        .returning();
      if (!removed) throw new OperationsNotFoundError('Esa deuda no estaba dada de baja');
      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'receivable.restored',
        actor: auditActor(context),
        after: null,
        before: { note: removed.note, reason: removed.reason },
        correlationId: context.correlationId,
        entityId: orderId,
        entityType: 'order',
        metadata: {},
        requestId: context.requestId,
        source: context.source,
      });
    });
  }

  /** Lo dado de baja, lo más nuevo primero. */
  public async listReceivableWriteoffs(input: { operatingSiteId?: string | null | undefined }) {
    const rows = await this.database
      .select({
        createdAt: receivableWriteoffs.createdAt,
        createdByName: users.displayName,
        currency: orders.currency,
        customerName: customers.displayName,
        cycleAlias: salesCycles.alias,
        cycleId: orders.salesCycleId,
        deliveryDate: orders.deliveryDate,
        note: receivableWriteoffs.note,
        orderId: orders.id,
        publicNumber: orders.publicNumber,
        reason: receivableWriteoffs.reason,
        totalMinor: sql<number>`${owedMinorSql()}::int`,
      })
      .from(receivableWriteoffs)
      .innerJoin(orders, eq(orders.id, receivableWriteoffs.orderId))
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .innerJoin(salesCycles, eq(salesCycles.id, orders.salesCycleId))
      .leftJoin(users, eq(users.id, receivableWriteoffs.createdByUserId))
      .where(input.operatingSiteId ? eq(orders.operatingSiteId, input.operatingSiteId) : undefined)
      .orderBy(desc(receivableWriteoffs.createdAt), asc(orders.publicNumber))
      .limit(1000);
    return { items: rows.map((row) => ({ ...row, totalMinor: Number(row.totalMinor) })) };
  }

  /** Los motivos de baja. Para elegir, sólo los activos; para configurarlos, todos. */
  public async listReceivableWriteoffReasons(input: { all?: boolean } = {}) {
    const items = await this.database
      .select({
        active: receivableWriteoffReasons.active,
        id: receivableWriteoffReasons.id,
        label: receivableWriteoffReasons.label,
        sortOrder: receivableWriteoffReasons.sortOrder,
      })
      .from(receivableWriteoffReasons)
      .where(input.all ? undefined : eq(receivableWriteoffReasons.active, true))
      .orderBy(asc(receivableWriteoffReasons.sortOrder), asc(receivableWriteoffReasons.label));
    return { items };
  }

  public async saveReceivableWriteoffReason(
    id: string | null,
    input: { active?: boolean | undefined; label: string },
    context: OperationsContext,
  ) {
    const label = input.label.trim();
    return this.database
      .transaction(async (transaction) => {
        const [before] = id
          ? await transaction
              .select()
              .from(receivableWriteoffReasons)
              .where(eq(receivableWriteoffReasons.id, id))
              .limit(1)
          : [];
        if (id && !before) throw new OperationsNotFoundError('No se encontró el motivo');
        const [saved] = before
          ? await transaction
              .update(receivableWriteoffReasons)
              .set({ active: input.active ?? before.active, label, updatedAt: new Date() })
              .where(eq(receivableWriteoffReasons.id, before.id))
              .returning()
          : await transaction
              .insert(receivableWriteoffReasons)
              .values({
                label,
                sortOrder: sql`(select coalesce(max(sort_order), 0) + 1 from receivable_writeoff_reasons)`,
              })
              .returning();
        if (!saved) throw new Error('El motivo no se guardó');
        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: before ? 'receivable_reason.updated' : 'receivable_reason.created',
          actor: auditActor(context),
          after: { active: saved.active, label: saved.label },
          before: before ? { active: before.active, label: before.label } : null,
          correlationId: context.correlationId,
          entityId: saved.id,
          entityType: 'receivable_writeoff_reason',
          metadata: {},
          requestId: context.requestId,
          source: context.source,
        });
        return {
          active: saved.active,
          id: saved.id,
          label: saved.label,
          sortOrder: saved.sortOrder,
        };
      })
      .catch(translateDatabaseConflict);
  }

  /** Los parámetros de cobros de una ciudad; sin fila, los de siempre. */
  public async receivableSettings(operatingSiteId: string) {
    const [row] = await this.database
      .select()
      .from(siteReceivableSettings)
      .where(eq(siteReceivableSettings.operatingSiteId, operatingSiteId))
      .limit(1);
    return {
      alertDaysBeforeClose: row?.alertDaysBeforeClose ?? 2,
      alertIncludesCash: row?.alertIncludesCash ?? false,
      countFromCycleId: row?.countFromCycleId ?? null,
      debtAfterDays: row?.debtAfterDays ?? null,
      oldDebtWeeks: row?.oldDebtWeeks ?? 6,
      reminderTemplate: row?.reminderTemplate ?? null,
    };
  }

  public async saveReceivableSettings(
    sites: readonly string[] | 'all',
    input: {
      alertDaysBeforeClose: number;
      alertIncludesCash: boolean;
      countFromCycleId: string | null;
      debtAfterDays: number | null;
      oldDebtWeeks: number;
      reminderTemplate: string | null;
    },
    context: OperationsContext,
  ) {
    const values = {
      ...input,
      reminderTemplate: input.reminderTemplate?.trim() || null,
    };
    await this.database.transaction(async (transaction) => {
      const audit = new AuditService(new PostgresAuditSink(transaction));
      const operatingSiteIds =
        sites === 'all'
          ? (await transaction.select({ id: operatingSites.id }).from(operatingSites)).map(
              (row) => row.id,
            )
          : sites;
      for (const operatingSiteId of operatingSiteIds) {
        const [before] = await transaction
          .select()
          .from(siteReceivableSettings)
          .where(eq(siteReceivableSettings.operatingSiteId, operatingSiteId))
          .limit(1);
        await transaction
          .insert(siteReceivableSettings)
          .values({ ...values, operatingSiteId, updatedAt: new Date() })
          .onConflictDoUpdate({
            set: { ...values, updatedAt: new Date() },
            target: siteReceivableSettings.operatingSiteId,
          });
        await audit.record({
          action: 'receivable_settings.updated',
          actor: auditActor(context),
          after: values,
          before: before
            ? {
                alertDaysBeforeClose: before.alertDaysBeforeClose,
                alertIncludesCash: before.alertIncludesCash,
                countFromCycleId: before.countFromCycleId,
                debtAfterDays: before.debtAfterDays,
                oldDebtWeeks: before.oldDebtWeeks,
                reminderTemplate: before.reminderTemplate,
              }
            : null,
          correlationId: context.correlationId,
          entityId: operatingSiteId,
          entityType: 'operating_site',
          metadata: {},
          requestId: context.requestId,
          source: context.source,
        });
      }
    });
  }

  /**
   * El informe de un período (FIXES_2026_10_22_PLAN.md): lo vendido, la plata por medio de pago con
   * lo cobrado y lo pendiente, quién debe, los cancelados y el stock. Sin el cliente STOCK, que no es
   * una venta. Se arma al momento: refleja los cobros registrados hasta ahora.
   */
  public async cycleReport(cycleId: string, operatingSiteId?: string | null) {
    const [week] = await this.database
      .select({ alias: salesCycles.alias, id: salesCycles.id, status: salesCycles.status })
      .from(salesCycles)
      .where(eq(salesCycles.id, cycleId))
      .limit(1);
    if (!week) throw new OperationsNotFoundError('No se encontró el período de venta');
    // El estado en la ciudad del informe, que puede haber cerrado antes que las otras.
    const cycle = (await this.cycleClosedIn(
      this.database,
      cycleId,
      operatingSiteId ?? null,
      week.status,
    ))
      ? { ...week, status: 'CLOSED' }
      : week;
    const scope = and(
      eq(orders.salesCycleId, cycleId),
      notStockCustomer,
      operatingSiteId ? eq(orders.operatingSiteId, operatingSiteId) : undefined,
    );

    const byMethod = await this.database
      .select({
        count: sql<number>`count(*)::int`,
        isCash: orderIsCash,
        method: orders.paymentExpectation,
        paidMinor: sql<number>`coalesce(sum(${orders.totalMinor}) filter (where ${orders.paidAt} is not null), 0)::int`,
        totalMinor: sql<number>`coalesce(sum(${orders.totalMinor}), 0)::int`,
      })
      .from(orders)
      .where(
        and(
          scope,
          ne(orders.status, 'CANCELLED'),
          // Sin pago no es una venta: no entra en la rendición por medio de pago.
          ne(orders.paymentExpectation, NO_CHARGE_PAYMENT_CODE),
        ),
      )
      .groupBy(orders.paymentExpectation)
      .orderBy(desc(sql`sum(${orders.totalMinor})`));
    const [cancelled] = await this.database
      .select({
        cookedCount: sql<number>`count(*) filter (where ${orders.cancelledToStock})::int`,
        cookedTotalMinor: sql<number>`coalesce(sum(${orders.totalMinor}) filter (where ${orders.cancelledToStock}), 0)::int`,
        count: sql<number>`count(*)::int`,
        totalMinor: sql<number>`coalesce(sum(${orders.totalMinor}), 0)::int`,
      })
      .from(orders)
      .where(and(scope, eq(orders.status, 'CANCELLED')));
    /*
     * Los cancelados uno por uno, y si ya se habían cocinado (2026-10-28): uno cancelado después de
     * que la planilla fue a cocina se cocinó igual, y el informe tiene que decir dónde quedó.
     */
    const cancelledRows = await this.database
      .select({
        customerName: customers.displayName,
        deliveryDate: orders.deliveryDate,
        id: orders.id,
        toStock: orders.cancelledToStock,
        totalMinor: orders.totalMinor,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .where(and(scope, eq(orders.status, 'CANCELLED')))
      .orderBy(asc(orders.deliveryDate));
    const cancelledItems =
      cancelledRows.length === 0
        ? []
        : await this.database
            .select({
              familyName: orderItems.productNameSnapshot,
              orderId: orderItems.orderId,
              quantityUnits: orderItems.quantityUnits,
              variantName: orderItems.variantSnapshot,
            })
            .from(orderItems)
            .where(
              inArray(
                orderItems.orderId,
                cancelledRows.map((row) => row.id),
              ),
            );
    const sheetsOfCycle = await this.database
      .select({ orders: kitchenSheets.orders })
      .from(kitchenSheets)
      .where(eq(kitchenSheets.salesCycleId, cycleId));
    const sentToKitchen = new Set(
      sheetsOfCycle.flatMap((sheet) => sheet.orders.map((order) => order.orderId)),
    );

    const methods = byMethod.map((row) => ({
      count: Number(row.count),
      isCash: Boolean(row.isCash),
      method: row.method,
      paidMinor: Number(row.paidMinor),
      pendingMinor: Number(row.totalMinor) - Number(row.paidMinor),
      totalMinor: Number(row.totalMinor),
    }));
    const sum = (pick: (row: (typeof methods)[number]) => number) =>
      methods.reduce((total, row) => total + pick(row), 0);

    const surplus = await this.surplusRows(this.database, cycleId);
    const writeoffs = await this.database
      .select({
        carried: sql<boolean>`${surplusWriteoffs.reason} like 'Cierre de período: pasó%'`,
        familyName: surplusWriteoffs.familyName,
        quantityUnits: surplusWriteoffs.quantityUnits,
        variantName: surplusWriteoffs.variantName,
      })
      .from(surplusWriteoffs)
      .where(eq(surplusWriteoffs.salesCycleId, cycleId));
    const stock = [...surplus.values()]
      .filter(
        (row) =>
          row.stockPlanificado > 0 ||
          row.sobrante > 0 ||
          row.vendidoOportunidad > 0 ||
          row.bajaMerma > 0,
      )
      .map((row) => {
        const own = writeoffs.filter(
          (item) => item.familyName === row.familyName && item.variantName === row.variantName,
        );
        const carriedOut = own
          .filter((item) => item.carried)
          .reduce((total, item) => total + item.quantityUnits, 0);
        return {
          carriedIn: row.sobrante,
          carriedOut,
          familyName: row.familyName,
          planned: row.stockPlanificado,
          sold: row.vendidoOportunidad,
          variantName: row.variantName,
          writtenOff: row.bajaMerma - carriedOut,
        };
      })
      .sort(compareProducts);

    const receivables = await this.listReceivables({ cycleId, operatingSiteId });
    return {
      cancelled: {
        cookedCount: Number(cancelled?.cookedCount ?? 0),
        cookedTotalMinor: Number(cancelled?.cookedTotalMinor ?? 0),
        count: Number(cancelled?.count ?? 0),
        orders: cancelledRows.map((row) => ({
          customerName: row.customerName,
          deliveryDate: row.deliveryDate,
          items: cancelledItems
            .filter((item) => item.orderId === row.id)
            .map((item) => `${item.familyName} ${item.variantName} × ${String(item.quantityUnits)}`)
            .join(', '),
          sentToKitchen: sentToKitchen.has(row.id),
          toStock: row.toStock,
          totalMinor: row.totalMinor,
        })),
        totalMinor: Number(cancelled?.totalMinor ?? 0),
      },
      cycle,
      generatedAt: new Date(),
      methods,
      receivables: receivables.items,
      stock,
      totals: {
        cashMinor: sum((row) => (row.isCash ? row.totalMinor : 0)),
        orderCount: sum((row) => row.count),
        paidMinor: sum((row) => row.paidMinor),
        pendingMinor: sum((row) => row.pendingMinor),
        totalMinor: sum((row) => row.totalMinor),
        transferMinor: sum((row) => (row.isCash ? 0 : row.totalMinor)),
      },
    };
  }

  public async listOrders(input: OrderListInput) {
    const cursor = input.cursor
      ? await this.database
          .select({
            createdAt: orders.createdAt,
            deliveryDate: orders.deliveryDate,
            id: orders.id,
          })
          .from(orders)
          .where(eq(orders.id, input.cursor))
          .limit(1)
          .then(([row]) => row)
      : null;
    if (input.cursor && !cursor)
      throw new OperationsNotFoundError('No se encontró la posición en la lista de pedidos');
    const byDelivery = input.sort === 'delivery';
    // Lo que viene después del último pedido traído, en el mismo orden que la página.
    const afterCursor = !cursor
      ? null
      : byDelivery
        ? or(
            gt(orders.deliveryDate, cursor.deliveryDate),
            and(
              eq(orders.deliveryDate, cursor.deliveryDate),
              or(
                lt(orders.createdAt, cursor.createdAt),
                and(eq(orders.createdAt, cursor.createdAt), lt(orders.id, cursor.id)),
              ),
            ),
          )!
        : or(
            lt(orders.createdAt, cursor.createdAt),
            and(eq(orders.createdAt, cursor.createdAt), lt(orders.id, cursor.id)),
          )!;

    const conditions = [
      // A concrete operation restricts the page; the global view leaves it unfiltered.
      ...(input.operatingSiteId ? [eq(orders.operatingSiteId, input.operatingSiteId)] : []),
      ...(input.status ? [eq(orders.status, input.status)] : []),
      ...(input.statuses && input.statuses.length > 0
        ? [inArray(orders.status, [...input.statuses])]
        : []),
      ...(input.customerId ? [eq(orders.customerId, input.customerId)] : []),
      ...(input.cycleId ? [eq(orders.salesCycleId, input.cycleId)] : []),
      ...(input.from ? [gte(orders.createdAt, new Date(input.from))] : []),
      ...(input.to ? [lte(orders.createdAt, new Date(input.to))] : []),
      ...(input.zone ? [eq(addressZone, input.zone)] : []),
      ...(input.search
        ? [
            or(
              ilike(orders.publicNumber, `%${input.search}%`),
              ilikeIgnoringAccents(customers.displayName, input.search),
            )!,
          ]
        : []),
      ...(afterCursor ? [afterCursor] : []),
    ];
    const orderRows = await this.database
      .select({ id: orders.id })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
      .leftJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(
        ...(byDelivery ? [asc(orders.deliveryDate)] : []),
        desc(orders.createdAt),
        desc(orders.id),
      )
      .limit(input.limit + 1);
    const hasMore = orderRows.length > input.limit;
    const pageRows = hasMore ? orderRows.slice(0, input.limit) : orderRows;
    const loaded = await this.loadOrders(
      this.database,
      pageRows.map(({ id }) => id),
    );
    /*
     * Los totales de todo lo filtrado, no de la página (2026-10-28). El pie de la lista sumaba sólo
     * los treinta cargados: con "Cargar más" daba $2.625.000 mientras el informe del período daba
     * $2.695.000, y parecía que el informe contaba un cancelado. Se calcula sólo con la primera
     * página; las siguientes no lo cambian. El dinero, como en el informe: sin cancelados ni stock.
     */
    let summary = null;
    if (!cursor) {
      const filtered = conditions.length > 0 ? and(...conditions) : undefined;
      const [row] = await this.database
        .select({
          orderCount: sql<number>`count(distinct ${orders.id})::int`,
          paidCount: sql<number>`count(distinct ${orders.id}) filter (where ${orders.paidAt} is not null)::int`,
          totalMinor: sql<number>`coalesce(sum(${orders.totalMinor}) filter (where ${orders.status} <> 'CANCELLED' and ${notStockCustomer}), 0)::bigint`,
        })
        .from(orders)
        .innerJoin(customers, eq(customers.id, orders.customerId))
        .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
        .leftJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
        .where(filtered);
      const [units] = await this.database
        .select({
          units: sql<number>`coalesce(sum(${orderItems.quantityUnits}), 0)::int`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .innerJoin(customers, eq(customers.id, orders.customerId))
        .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
        .leftJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
        .where(and(filtered, ne(orders.status, 'CANCELLED')));
      summary = {
        orderCount: Number(row?.orderCount ?? 0),
        paidCount: Number(row?.paidCount ?? 0),
        totalMinor: Number(row?.totalMinor ?? 0),
        units: Number(units?.units ?? 0),
      };
    }
    return {
      items: loaded,
      nextCursor: hasMore ? (pageRows.at(-1)?.id ?? null) : null,
      summary,
    };
  }

  /**
   * Los pedidos que entran en una exportación, ya paginados y con todo lo que las dos salidas
   * necesitan.
   *
   * Devuelve filas y no un archivo a propósito: el CSV y la planilla son dos presentaciones del
   * mismo recorte, y armar acá una de las dos obligaba a que la capa de datos supiera de formatos.
   * El alias del ciclo viaja con las filas porque la planilla lo pone de título y consultarlo
   * aparte, desde el handler, sería una segunda ida a la base para un texto.
   */
  /**
   * Los pedidos del período para el informe en columnas largas (ORDERS_PERIOD_REPORT_PLAN.md).
   *
   * Los que se cocinan (confirmados, listos y entregados), sin el cliente "STOCK". Con lo que la
   * planilla necesita y la lista de pedidos no trae: cuántas comidas tiene cada vianda, el reparto y
   * la parada en la ruta del día con su tiempo estimado (desde el origen de la operación).
   */
  public async periodOrdersReport(input: {
    cycleId: string;
    operatingSiteId?: string | null | undefined;
    runId?: string | undefined;
    zone?: string | undefined;
  }): Promise<{ cycleAlias: string | null; orders: PeriodReportOrder[] }> {
    const [cycle] = await this.database
      .select({ alias: salesCycles.alias })
      .from(salesCycles)
      .where(eq(salesCycles.id, input.cycleId))
      .limit(1);
    if (!cycle) throw new OperationsNotFoundError('No se encontró el período');

    const idRows = await this.database
      .select({ id: orders.id, runId: orders.deliveryRunId, siteId: orders.operatingSiteId })
      .from(orders)
      .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
      .leftJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
      .where(
        and(
          eq(orders.salesCycleId, input.cycleId),
          inArray(orders.status, ['CONFIRMED', 'READY', 'DELIVERED']),
          notStockCustomer,
          input.operatingSiteId ? eq(orders.operatingSiteId, input.operatingSiteId) : undefined,
          input.runId ? eq(orders.deliveryRunId, input.runId) : undefined,
          input.zone ? eq(addressZone, input.zone) : undefined,
        ),
      );
    const loaded = await this.loadOrders(
      this.database,
      idRows.map(({ id }) => id),
    );
    if (loaded.length === 0) return { cycleAlias: cycle.alias, orders: [] };
    const orderIds = loaded.map(({ id }) => id);

    // Cuántas comidas trae cada vianda y si es un Intuitivo: de la variante de cada ítem.
    const itemKinds = await this.database
      .select({
        composable: sql<boolean>`${productFamilies.kind} = 'COMPOSABLE'`,
        id: orderItems.id,
        mealsPerUnit: productVariants.mealsPerUnit,
      })
      .from(orderItems)
      .leftJoin(productVariants, eq(productVariants.id, orderItems.productVariantId))
      .leftJoin(productFamilies, eq(productFamilies.id, productVariants.productFamilyId))
      .where(inArray(orderItems.orderId, orderIds));
    const kindOf = new Map(itemKinds.map((row) => [row.id, row]));

    const runIds = [...new Set(idRows.map((row) => row.runId).filter((id) => id !== null))];
    const runs =
      runIds.length === 0
        ? []
        : await this.database
            .select({
              id: deliveryRuns.id,
              label: deliveryRuns.label,
              window: deliveryRuns.timeWindow,
            })
            .from(deliveryRuns)
            .where(inArray(deliveryRuns.id, runIds));
    const runOf = new Map(
      runs.map((run) => [run.id, run.window ? `${run.label} · ${run.window}` : run.label]),
    );
    const runIdOf = new Map(idRows.map((row) => [row.id, row.runId]));

    /*
     * La parada de cada pedido: de la ruta publicada si la hay, si no de la última propuesta. El
     * tiempo estimado se calcula sobre la ruta entera, en orden, desde el origen de la operación.
     */
    const stops = await this.database
      .select({
        label: deliveryRoutes.label,
        orderId: deliveryStops.orderId,
        originLatitude: operatingSites.originLatitude,
        originLongitude: operatingSites.originLongitude,
        routeId: deliveryRoutes.id,
        sequence: deliveryStops.sequence,
        status: deliveryRoutes.status,
        updatedAt: deliveryRoutes.updatedAt,
      })
      .from(deliveryStops)
      .innerJoin(deliveryRoutes, eq(deliveryRoutes.id, deliveryStops.routeId))
      .innerJoin(operatingSites, eq(operatingSites.id, deliveryRoutes.operatingSiteId))
      .where(inArray(deliveryStops.orderId, orderIds));
    const rank = (stop: (typeof stops)[number]) => (stop.status === 'draft' ? 1 : 0);
    const chosen = new Map<string, (typeof stops)[number]>();
    for (const stop of stops) {
      const current = chosen.get(stop.orderId);
      if (
        !current ||
        rank(stop) < rank(current) ||
        (rank(stop) === rank(current) && stop.updatedAt > current.updatedAt)
      )
        chosen.set(stop.orderId, stop);
    }
    const point = new Map(
      loaded.map((order) => [
        order.id,
        order.deliveryLatitude !== null && order.deliveryLongitude !== null
          ? { latitude: order.deliveryLatitude, longitude: order.deliveryLongitude }
          : null,
      ]),
    );
    const neighborhoodOf = new Map(
      (
        await this.database
          .select({ id: orders.id, neighborhood: neighborhoods.displayName })
          .from(orders)
          .innerJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
          .innerJoin(neighborhoods, eq(neighborhoods.id, customerAddresses.neighborhoodId))
          .where(inArray(orders.id, orderIds))
      ).map((row) => [row.id, row.neighborhood]),
    );
    const minutesOf = new Map<string, number | null>();
    const routeIds = [...new Set([...chosen.values()].map((stop) => stop.routeId))];
    for (const routeId of routeIds) {
      const routeStops = [...chosen.values()]
        .filter((stop) => stop.routeId === routeId)
        .sort((left, right) => left.sequence - right.sequence);
      const first = routeStops[0];
      const origin =
        first && first.originLatitude !== null && first.originLongitude !== null
          ? { latitude: Number(first.originLatitude), longitude: Number(first.originLongitude) }
          : null;
      const minutes = estimateRouteMinutes(
        origin,
        routeStops.map((stop) => point.get(stop.orderId) ?? null),
      );
      routeStops.forEach((stop, index) => minutesOf.set(stop.orderId, minutes[index] ?? null));
    }

    return {
      cycleAlias: cycle.alias,
      orders: loaded.map((order) => {
        const stop = chosen.get(order.id);
        const runId = runIdOf.get(order.id) ?? null;
        return {
          addressLine1: order.deliveryAddress,
          addressLine2: order.deliveryAddressLine2,
          customerName: order.customer.displayName,
          deliveryDate: order.deliveryDate,
          dietaryInstructions: order.dietaryInstructions,
          isNew: order.customer.isNew,
          tags: order.tags.map((tag) => ({
            deliverySheet: tag.deliverySheet,
            name: tag.name,
            ordersSheet: tag.ordersSheet,
          })),
          items: order.items.map((item) => {
            const kind = kindOf.get(item.id);
            return {
              composable: kind?.composable ?? item.dishSelections.length > 0,
              dishSelections: item.dishSelections,
              dishSources: item.dishSources,
              stockLabel: item.stockLot?.cycleAlias ?? null,
              nameLabel: item.stockLot?.nameLabel ?? false,
              familyName: item.productName,
              mealsPerUnit: kind?.mealsPerUnit ?? 5,
              quantityUnits: item.quantityUnits,
              variantName: item.variantName,
            };
          }),
          neighborhood: neighborhoodOf.get(order.id) ?? null,
          notes: order.notes,
          paid: order.paidAt !== null,
          paymentExpectation: order.paymentExpectation,
          phone: order.customer.whatsapp ?? order.customer.phone,
          publicNumber: order.publicNumber,
          source: order.source,
          route: stop
            ? {
                minutes: minutesOf.get(order.id) ?? null,
                routeLabel: stop.label ?? stop.routeId,
                sequence: stop.sequence,
              }
            : null,
          run: runId ? (runOf.get(runId) ?? null) : null,
          timeSlot: order.deliveryTimeSlot,
          totalMinor: order.totalMinor,
          zone: zoneOfOrder(order),
        };
      }),
    };
  }

  public async exportOrders(
    input: Omit<OrderListInput, 'cursor' | 'limit'>,
    context: OperationsContext,
    format: 'csv' | 'xlsx' = 'csv',
  ): Promise<{ cycleAlias: string | null; rows: OrderExportRow[] }> {
    const exported: Awaited<ReturnType<PostgresOperationsService['getOrder']>>[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.listOrders({ ...input, cursor, limit: 100 });
      exported.push(...page.items);
      if (exported.length >= 5_000 && page.nextCursor) {
        throw new OperationsConflictError(
          'La exportación supera los 5000 pedidos; acotá los filtros y volvé a intentar',
        );
      }
      cursor = page.nextCursor ?? undefined;
    } while (cursor);

    await this.database.transaction(async (transaction) => {
      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'orders.exported',
        actor: auditActor(context),
        after: { count: exported.length, format },
        correlationId: context.correlationId,
        entityId: context.requestId,
        entityType: 'order_collection',
        metadata: {
          filters: Object.fromEntries(
            Object.entries(input).filter(
              (entry): entry is [string, string] => entry[1] !== undefined,
            ),
          ),
        },
        requestId: context.requestId,
        source: context.source,
      });
    });

    const [cycle] = input.cycleId
      ? await this.database
          .select({ alias: salesCycles.alias })
          .from(salesCycles)
          .where(eq(salesCycles.id, input.cycleId))
          .limit(1)
      : [];

    return {
      cycleAlias: cycle?.alias ?? null,
      rows: exported.map((order) => ({
        createdAt: order.createdAt,
        currency: order.currency,
        customerDisplayName: order.customer.displayName,
        customerWhatsapp: order.customer.whatsapp ?? order.customer.phone,
        deliveryAddress: order.deliveryAddress,
        deliveryDate: order.deliveryDate,
        deliveryZone: zoneOfOrder(order),
        dietaryInstructions: order.dietaryInstructions,
        items: order.items.map((item) => ({
          dishSelections: item.dishSelections,
          productName: item.productName,
          quantityUnits: item.quantityUnits,
          variantName: item.variantName,
        })),
        paidAt: order.paidAt,
        paymentExpectation: order.paymentExpectation,
        publicNumber: order.publicNumber,
        source: order.source,
        status: order.status,
        totalMinor: order.totalMinor,
      })),
    };
  }

  /**
   * Flat, one-row-per-customer data for the Excel export. Deliberately not built by calling
   * `getCustomer` per row: that would be one round trip per customer, and this walks thousands.
   * Instead it pages the same filtered list the screen shows, then does one bulk query each for
   * identities and addresses.
   *
   * Returns every field; the caller picks which columns to keep, so the column choice lives with
   * the presentation and this stays a single query shape.
   */
  public async exportCustomers(
    input: Omit<CustomerListInput, 'cursor' | 'limit'>,
    context: OperationsContext,
  ) {
    const collected: { createdAt: Date; displayName: string; id: string; status: string }[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.listCustomers({ ...input, cursor, limit: 200 }, false);
      collected.push(...page.items);
      if (collected.length >= 10_000 && page.nextCursor) {
        throw new OperationsConflictError(
          'La exportación supera los 10000 clientes; acotá los filtros antes de reintentar.',
        );
      }
      cursor = page.nextCursor ?? undefined;
    } while (cursor);

    const customerIds = collected.map(({ id }) => id);
    const [profiles, identities, addresses] = await Promise.all([
      customerIds.length === 0
        ? []
        : this.database
            .select({
              firstName: customers.firstName,
              id: customers.id,
              internalNotes: customers.internalNotes,
              lastName: customers.lastName,
              updatedAt: customers.updatedAt,
            })
            .from(customers)
            .where(inArray(customers.id, customerIds)),
      customerIds.length === 0
        ? []
        : this.database
            .select({
              customerId: customerIdentities.customerId,
              primary: customerIdentities.primary,
              type: customerIdentities.type,
              value: customerIdentities.valueDisplay,
            })
            .from(customerIdentities)
            .where(
              and(
                inArray(customerIdentities.customerId, customerIds),
                eq(customerIdentities.active, true),
              ),
            ),
      customerIds.length === 0
        ? []
        : this.database
            .select({
              city: customerAddresses.city,
              customerId: customerAddresses.customerId,
              geocodingStatus: customerAddresses.geocodingStatus,
              latitude: customerAddresses.latitude,
              longitude: customerAddresses.longitude,
              primary: customerAddresses.primary,
              writtenAddress: customerAddresses.writtenAddress,
              zoneName: geographicZones.displayName,
            })
            .from(customerAddresses)
            .innerJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
            .where(
              and(
                inArray(customerAddresses.customerId, customerIds),
                eq(customerAddresses.active, true),
              ),
            ),
    ]);

    const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
    const identityValue = (customerId: string, type: string) =>
      identities.find((identity) => identity.customerId === customerId && identity.type === type)
        ?.value ?? null;

    const rows = collected.map((customer) => {
      const profile = profileById.get(customer.id);
      const owned = addresses.filter((address) => address.customerId === customer.id);
      // The primary address is the one an operator means by "the customer's address"; falling back
      // to the first keeps a customer whose addresses predate the primary flag from exporting blank.
      const address = owned.find((candidate) => candidate.primary) ?? owned[0];
      return {
        addressCity: address?.city ?? null,
        addressCount: owned.length,
        addressZone: address?.zoneName ?? null,
        createdAt: customer.createdAt,
        displayName: customer.displayName,
        email: identityValue(customer.id, 'email'),
        firstName: profile?.firstName ?? null,
        geocodingStatus: address?.geocodingStatus ?? null,
        id: customer.id,
        internalNotes: profile?.internalNotes ?? null,
        lastName: profile?.lastName ?? null,
        latitude: address?.latitude ?? null,
        longitude: address?.longitude ?? null,
        phone: identityValue(customer.id, 'phone'),
        status: customer.status,
        updatedAt: profile?.updatedAt ?? customer.createdAt,
        whatsapp: identityValue(customer.id, 'whatsapp'),
        writtenAddress: address?.writtenAddress ?? null,
      };
    });

    await this.database.transaction(async (transaction) => {
      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'customers.exported',
        actor: auditActor(context),
        after: { count: rows.length, format: 'xlsx' },
        correlationId: context.correlationId,
        entityId: context.requestId,
        entityType: 'customer_collection',
        requestId: context.requestId,
        source: context.source,
      });
    });

    return rows;
  }

  /** The cancellation-reason catalog, in presentation order. */
  public async listCancellationReasons(onlyActive = false) {
    return this.database
      .select({
        active: cancellationReasons.active,
        code: cancellationReasons.code,
        countsAsFailedDelivery: cancellationReasons.countsAsFailedDelivery,
        displayName: cancellationReasons.displayName,
        id: cancellationReasons.id,
        sortOrder: cancellationReasons.sortOrder,
      })
      .from(cancellationReasons)
      .where(onlyActive ? eq(cancellationReasons.active, true) : undefined)
      .orderBy(asc(cancellationReasons.sortOrder), asc(cancellationReasons.displayName));
  }

  /**
   * Replaces the catalog wholesale, same shape as payment methods. A reason already referenced by a
   * cancelled order survives deletion as a null on that order (`on delete set null`), so history is
   * never rewritten by an admin tidying the list.
   */
  public async replaceCancellationReasons(
    reasons: readonly {
      active: boolean;
      code: string;
      countsAsFailedDelivery: boolean;
      displayName: string;
    }[],
    context: OperationsContext,
  ) {
    const codes = reasons.map((reason) => reason.code.trim().toLowerCase());

    await this.database.transaction(async (transaction) => {
      if (codes.length > 0) {
        await transaction
          .delete(cancellationReasons)
          .where(notInArray(cancellationReasons.code, codes));
      }

      for (const [index, reason] of reasons.entries()) {
        const code = reason.code.trim().toLowerCase();
        await transaction
          .insert(cancellationReasons)
          .values({
            active: reason.active,
            code,
            countsAsFailedDelivery: reason.countsAsFailedDelivery,
            displayName: reason.displayName.trim(),
            sortOrder: index,
          })
          .onConflictDoUpdate({
            set: {
              active: reason.active,
              countsAsFailedDelivery: reason.countsAsFailedDelivery,
              displayName: reason.displayName.trim(),
              sortOrder: index,
              updatedAt: new Date(),
            },
            target: cancellationReasons.code,
          });
      }

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'cancellation_reasons.updated',
        actor: auditActor(context),
        after: { count: reasons.length },
        correlationId: context.correlationId,
        entityId: context.requestId,
        entityType: 'cancellation_reason_catalog',
        requestId: context.requestId,
        source: context.source,
      });
    });

    return this.listCancellationReasons();
  }

  public async getOrder(orderId: string) {
    const order = await this.loadOrder(this.database, orderId);
    if (!order) throw new OperationsNotFoundError('No se encontró el pedido');
    return order;
  }

  // Public "seguimiento" (CMS_AND_PUBLIC_WEB.md's "obtener seguimiento por token/enlace"): a
  // visitor proves they placed the order by supplying the same contact they checked out with,
  // not by knowing the publicNumber alone — publicNumber is sequential and guessable, so pairing
  // it with a contact match is what keeps this from being an enumeration hole. Returns null (never
  // throws) on any mismatch so a wrong guess looks identical to a nonexistent order.
  public async trackPublicOrder(publicNumber: string, contact: string) {
    const [row] = await this.database
      .select({ customerId: orders.customerId, id: orders.id })
      .from(orders)
      .where(eq(orders.publicNumber, publicNumber.trim().toUpperCase()))
      .limit(1);
    if (!row) return null;

    // The contact might be an email or a phone number and normalization for the wrong shape
    // throws (e.g. "not enough digits" for an email passed as a phone) rather than returning
    // null, so each candidate is normalized independently and a bad shape just drops that
    // candidate instead of failing the whole lookup.
    const normalizedEmail = normalizeCustomerIdentity('email', contact);
    let normalizedPhone: string | null;
    try {
      normalizedPhone = normalizeCustomerIdentity('phone', contact);
    } catch {
      normalizedPhone = null;
    }
    const [identity] = await this.database
      .select({ id: customerIdentities.id })
      .from(customerIdentities)
      .where(
        and(
          eq(customerIdentities.customerId, row.customerId),
          eq(customerIdentities.active, true),
          or(
            eq(customerIdentities.valueNormalized, normalizedEmail),
            ...(normalizedPhone ? [eq(customerIdentities.valueNormalized, normalizedPhone)] : []),
          ),
        ),
      )
      .limit(1);
    if (!identity) return null;

    const order = await this.loadOrder(this.database, row.id);
    if (!order) return null;

    const history = await this.database
      .select({ createdAt: orderStatusHistory.createdAt, toStatus: orderStatusHistory.toStatus })
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, row.id))
      .orderBy(asc(orderStatusHistory.createdAt));

    return { history, order };
  }

  public async orderHistory(orderId: string) {
    const [order] = await this.database
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new OperationsNotFoundError('No se encontró el pedido');
    return (
      this.database
        .select({
          actorDisplayName: users.displayName,
          actorUserId: orderStatusHistory.actorUserId,
          createdAt: orderStatusHistory.createdAt,
          fromStatus: orderStatusHistory.fromStatus,
          id: orderStatusHistory.id,
          reason: orderStatusHistory.reason,
          toStatus: orderStatusHistory.toStatus,
        })
        .from(orderStatusHistory)
        // `left`: el id del actor se guarda suelto, y un usuario borrado no puede hacer
        // desaparecer el cambio del historial.
        .leftJoin(users, eq(users.id, orderStatusHistory.actorUserId))
        .where(eq(orderStatusHistory.orderId, orderId))
        .orderBy(asc(orderStatusHistory.createdAt))
    );
  }

  public async orderRevisionHistory(orderId: string) {
    const [order] = await this.database
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new OperationsNotFoundError('No se encontró el pedido');
    return this.database
      .select({
        actorDisplayName: users.displayName,
        actorUserId: orderRevisions.actorUserId,
        createdAt: orderRevisions.createdAt,
        id: orderRevisions.id,
        reason: orderRevisions.reason,
        revision: orderRevisions.revision,
        snapshot: orderRevisions.snapshot,
      })
      .from(orderRevisions)
      .leftJoin(users, eq(users.id, orderRevisions.actorUserId))
      .where(eq(orderRevisions.orderId, orderId))
      .orderBy(desc(orderRevisions.revision));
  }

  // Regional public number. The counter row is updated and returned in one statement so two
  // concurrent orders in the same operation cannot claim the same number; the exact format is
  // administrable data (the operation's prefix) and never a hardcoded condition (ADR-028).
  private async nextPublicNumber(
    transaction: DatabaseTransaction,
    operatingSiteId: string,
  ): Promise<string> {
    const [site] = await transaction
      .select({ orderPrefix: operatingSites.orderPrefix })
      .from(operatingSites)
      .where(eq(operatingSites.id, operatingSiteId))
      .limit(1);
    if (!site) throw new OperationsNotFoundError('No se encontró la sede');

    const [counter] = await transaction
      .insert(operatingSiteOrderCounters)
      .values({ lastOrderNumber: 1, operatingSiteId })
      .onConflictDoUpdate({
        set: {
          lastOrderNumber: sql`${operatingSiteOrderCounters.lastOrderNumber} + 1`,
          updatedAt: new Date(),
        },
        target: operatingSiteOrderCounters.operatingSiteId,
      })
      .returning({ lastOrderNumber: operatingSiteOrderCounters.lastOrderNumber });
    if (!counter) throw new Error('Order counter update did not return a row');

    return `${site.orderPrefix}-${String(counter.lastOrderNumber).padStart(5, '0')}`;
  }

  // The composable variety is found by kind, never by name. Its display name is only used as the
  // snapshot label for a composed unit (ADR-030).
  private async composableFamilyName(database: Database | DatabaseTransaction): Promise<string> {
    const [family] = await database
      .select({ displayName: productFamilies.displayName })
      .from(productFamilies)
      .where(and(eq(productFamilies.kind, 'COMPOSABLE'), eq(productFamilies.active, true)))
      .orderBy(asc(productFamilies.displayName))
      .limit(1);

    if (!family)
      throw new OperationsConflictError(
        'No hay una variedad componible activa configurada en el catálogo',
      );
    return family.displayName;
  }

  /**
   * Loads a whole page of orders in four queries regardless of page size. Fetching one order at a
   * time cost 4N round trips, which on a serverless function holding a single connection to a
   * database in another region made the listing the slowest screen in the product.
   *
   * The result keeps the caller's id order, because that is the pagination order.
   */
  private async loadOrders(database: Database | DatabaseTransaction, orderIds: readonly string[]) {
    if (orderIds.length === 0) return [];

    const rows = await database
      .select({
        createdAt: orders.createdAt,
        currency: orders.currency,
        customerDisplayName: customers.displayName,
        customerId: customers.id,
        deliveryAddress: orders.deliveryAddressSnapshot,
        deliveryAddressId: orders.deliveryAddressId,
        deliveryDate: orders.deliveryDate,
        deliveryLocationUrl: orders.deliveryLocationUrlSnapshot,
        /*
         * Las coordenadas de la dirección de entrega, para poder mostrar el mapa en la ficha del
         * pedido. Salen de la dirección viva y no de un snapshot: si el domicilio se geocodificó
         * después de tomarse el pedido, el mapa aparece igual.
         */
        deliveryLatitude: customerAddresses.latitude,
        deliveryLongitude: customerAddresses.longitude,
        /* La ventana de entrega del domicilio, para los avisos: "{{ reparto.ventana }}" es
           justo el dato que evita el mensaje siguiente preguntando a que hora llega. */
        deliveryWindow: customerAddresses.deliveryWindow,
        deliveryZone: addressZone,
        id: orders.id,
        isNewOverride: orders.isNewOverride,
        menuId: orders.weeklyMenuId,
        // La ciudad de la operación, no la del domicilio: es la que decide numeración, menú y
        // precios, y la que alguien busca cuando pregunta "¿de dónde era este pedido?".
        operatingSiteName: operatingSites.displayName,
        operatingSiteId: orders.operatingSiteId,
        notes: orders.notes,
        deliveryAddressLine2: orders.deliveryAddressLine2,
        // Lo cargado antes del nombre corto (2026-12-05) tiene copiado el nombre completo de la zona:
        // se lee con el corto, sin reescribir el pedido.
        deliveryDayText: sql<
          string | null
        >`case when trim(${orders.deliveryDayText}) = ${geographicZones.displayName} then ${zoneLabelSql()} else ${orders.deliveryDayText} end`,
        deliveryTimeSlot: orders.deliveryTimeSlot,
        paidAt: orders.paidAt,
        paymentExpectation: orders.paymentExpectation,
        publicNumber: orders.publicNumber,
        salesCycleId: orders.salesCycleId,
        source: orders.source,
        status: orders.status,
        totalMinor: orders.totalMinor,
        updatedAt: orders.updatedAt,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
      .leftJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
      .leftJoin(operatingSites, eq(operatingSites.id, orders.operatingSiteId))
      .where(inArray(orders.id, [...orderIds]));
    if (rows.length === 0) return [];

    const presentIds = rows.map(({ id }) => id);
    const itemRows = await database
      .select({
        id: orderItems.id,
        // Necesario para editar los ítems: es lo que dice a qué variedad del menú apunta cada
        // línea. Puede ser null —los ítems apuntan con `on delete set null`— y en ese caso la
        // pantalla pide volver a elegirla en vez de esconder el ítem.
        offeringId: orderItems.offeringId,
        orderId: orderItems.orderId,
        productName: orderItems.productNameSnapshot,
        quantityUnits: orderItems.quantityUnits,
        totalMinor: orderItems.totalMinor,
        unitPriceMinor: orderItems.unitPriceMinor,
        variantName: orderItems.variantSnapshot,
        stockLotId: orderItems.stockLotId,
        stockLotCycleAlias: salesCycles.alias,
        nameLabel: orderItems.nameLabel,
      })
      .from(orderItems)
      .leftJoin(stockLots, eq(stockLots.id, orderItems.stockLotId))
      .leftJoin(salesCycles, eq(salesCycles.id, stockLots.salesCycleId))
      .where(inArray(orderItems.orderId, presentIds));
    const selections =
      itemRows.length === 0
        ? []
        : await database
            .select({
              dishName: orderItemSelections.dishNameSnapshot,
              orderItemId: orderItemSelections.orderItemId,
              slot: orderItemSelections.slot,
              sourceFamily: orderItemSelections.sourceFamilySnapshot,
              sourceSlot: orderItemSelections.sourceSlot,
            })
            .from(orderItemSelections)
            .where(
              inArray(
                orderItemSelections.orderItemId,
                itemRows.map(({ id }) => id),
              ),
            )
            .orderBy(asc(orderItemSelections.slot));
    const instructions = await database
      .select({
        instruction: orderDietaryInstructions.instruction,
        orderId: orderDietaryInstructions.orderId,
      })
      .from(orderDietaryInstructions)
      .where(inArray(orderDietaryInstructions.orderId, presentIds));

    const dishesByItem = new Map<string, string[]>();
    const sourcesByItem = new Map<string, ({ familyName: string; slot: number } | null)[]>();
    for (const selection of selections) {
      const bucket = dishesByItem.get(selection.orderItemId);
      if (bucket) bucket.push(selection.dishName);
      else dishesByItem.set(selection.orderItemId, [selection.dishName]);
      const source =
        selection.sourceFamily !== null && selection.sourceSlot !== null
          ? { familyName: selection.sourceFamily, slot: selection.sourceSlot }
          : null;
      sourcesByItem.set(selection.orderItemId, [
        ...(sourcesByItem.get(selection.orderItemId) ?? []),
        source,
      ]);
    }
    const itemsByOrder = new Map<string, typeof itemRows>();
    for (const item of itemRows) {
      const bucket = itemsByOrder.get(item.orderId);
      if (bucket) bucket.push(item);
      else itemsByOrder.set(item.orderId, [item]);
    }
    const instructionsByOrder = new Map<string, string[]>();
    for (const entry of instructions) {
      const bucket = instructionsByOrder.get(entry.orderId);
      if (bucket) bucket.push(entry.instruction);
      else instructionsByOrder.set(entry.orderId, [entry.instruction]);
    }

    // An operator looking at an order almost always needs to reach the customer — calling about a
    // delivery is the single most common next action — so the contact travels with the order
    // rather than requiring a second trip to the customer's ficha.
    const contactRows = await database
      .select({
        customerId: customerIdentities.customerId,
        type: customerIdentities.type,
        value: customerIdentities.valueDisplay,
      })
      .from(customerIdentities)
      .where(
        and(
          inArray(
            customerIdentities.customerId,
            rows.map((row) => row.customerId),
          ),
          eq(customerIdentities.active, true),
        ),
      );
    const contactFor = (customerId: string, type: string) =>
      contactRows.find((row) => row.customerId === customerId && row.type === type)?.value ?? null;

    // "NUEVO" es del pedido: sólo en el primer período del cliente (isNewOrder).
    const customerIds = [...new Set(rows.map((row) => row.customerId))];
    const newnessRows = await database
      .select({
        firstCycleId: sql<
          string | null
        >`(select o.sales_cycle_id from orders o join sales_cycles sc on sc.id = o.sales_cycle_id where o.customer_id = "customers"."id" and o.status <> 'CANCELLED' order by sc.open_at, o.created_at limit 1)`,
        id: customers.id,
        override: customers.isNewOverride,
      })
      .from(customers)
      .where(inArray(customers.id, customerIds));
    const isNewFor = (row: {
      customerId: string;
      isNewOverride: boolean | null;
      salesCycleId: string;
    }) => {
      const customer = newnessRows.find((entry) => entry.id === row.customerId);
      return isNewOrder({
        customerOverride: customer?.override ?? null,
        inFirstPeriod: customer?.firstCycleId === row.salesCycleId,
        orderOverride: row.isNewOverride,
      });
    };

    const partsByOrder = await paymentPartsByOrder(database, presentIds);
    // Los tags del pedido y los de su cliente que valen en su ciudad (2026-11-28).
    const tagsOfOrder = await tagsByOrder(database, presentIds);
    const byId = new Map(
      rows.map((row) => [
        row.id,
        {
          ...row,
          // El pago dividido, con el tilde de cada parte (2026-11-17). Vacío: un solo medio.
          paymentParts: partsByOrder.get(row.id) ?? [],
          tags: tagsOfOrder.get(row.id) ?? [],
          // `numeric` llega como texto desde Postgres; el contrato pide números.
          deliveryLatitude: row.deliveryLatitude === null ? null : Number(row.deliveryLatitude),
          deliveryLongitude: row.deliveryLongitude === null ? null : Number(row.deliveryLongitude),
          customer: {
            displayName: row.customerDisplayName,
            email: contactFor(row.customerId, 'email'),
            id: row.customerId,
            isNew: isNewFor(row),
            phone: contactFor(row.customerId, 'phone'),
            whatsapp: contactFor(row.customerId, 'whatsapp'),
          },
          dietaryInstructions: instructionsByOrder.get(row.id) ?? [],
          // orderId is the grouping key, not part of the item DTO.
          items: (itemsByOrder.get(row.id) ?? []).map((item) => ({
            dishSelections: dishesByItem.get(item.id) ?? [],
            dishSources: sourcesByItem.get(item.id) ?? [],
            id: item.id,
            offeringId: item.offeringId,
            productName: item.productName,
            quantityUnits: item.quantityUnits,
            // Del stock de un período anterior: de cuál ("Octubre 2").
            stockLot: item.stockLotId
              ? {
                  cycleAlias: item.stockLotCycleAlias ?? '',
                  id: item.stockLotId,
                  // Lleva etiqueta con el nombre de quien la compra (2026-11-28).
                  nameLabel: item.nameLabel,
                }
              : null,
            totalMinor: item.totalMinor,
            unitPriceMinor: item.unitPriceMinor,
            variantName: item.variantName,
          })),
        },
      ]),
    );

    return orderIds.map((id) => byId.get(id)).filter((row) => row !== undefined);
  }

  private async loadOrder(database: Database | DatabaseTransaction, orderId: string) {
    const [order] = await this.loadOrders(database, [orderId]);
    return order ?? null;
  }

  /**
   * Borrar un pedido de verdad, no cancelarlo.
   *
   * Cancelar deja el pedido a la vista con estado `CANCELLED`, que es lo correcto para una venta que
   * existió y no se concretó: el historial tiene que poder explicarla. Esto es otra cosa — es para
   * lo que nunca fue una venta, como las pruebas que quedaron de antes de abrir. Por eso no hay
   * estado nuevo: la fila deja de existir.
   *
   * No se puede deshacer, y por eso pide un motivo.
   *
   * ## Lo que queda cuando el pedido ya no está
   *
   * La auditoría, con una foto de lo que se borró: número público, cliente, estado, fecha de
   * entrega, total y cuánta plata tenía registrada. Va **antes** del borrado y lleva la foto en el
   * cuerpo, no sólo el `entityId`: después del delete no hay fila a la que apuntar, así que un
   * evento que sólo dijera "se borró el pedido tal id" no respondería la única pregunta que alguien
   * va a hacer, que es cuál era.
   *
   * ## El orden
   *
   * Cuatro claves foráneas `restrict` lo bloquean —`cash_settlements.collection_id`,
   * `cash_collections.order_id`, `transfer_reconciliations.order_id`, `delivery_stops.order_id`— y
   * con el orden equivocado Postgres tumba la transacción sin borrar nada. Es el mismo orden que
   * usa `wipe-operations.ts`, acotado a un pedido. Lo que cuelga por `cascade` —ítems, platos
   * elegidos, indicaciones, historial de estados, revisiones, pagos— se va solo.
   *
   * Se borra aunque tenga plata cobrada: quien lo pide es dueño de ese dato y lo está viendo en la
   * pantalla antes de confirmar. Lo que no se hace es borrarlo en silencio — el monto queda escrito
   * en la auditoría.
   */
  /**
   * Los pedidos repetidos del período en curso: el mismo cliente con exactamente el mismo pedido
   * (variedades, cantidades y platos) más de una vez, sin contar los cancelados.
   *
   * Es la forma de corregir lo que ya entró duplicado —una planilla importada dos veces, un
   * pedido cargado a mano y también por correo—. No borra nada: lista los grupos, del más viejo
   * al más nuevo, y la pantalla deja eliminar los que sobran con el borrado de siempre (que pide
   * motivo y queda auditado). Dos pedidos iguales pueden ser legítimos: decide una persona.
   */
  public async findDuplicateOrders(operatingSiteId?: string | null) {
    const [cycle] = await this.database
      .select({ id: salesCycles.id })
      .from(salesCycles)
      .where(lte(salesCycles.openAt, new Date()))
      .orderBy(desc(sql`${salesCycles.closeAt} >= now()`), desc(salesCycles.openAt))
      .limit(1);
    if (!cycle) return [];

    const rows = await this.database
      .select({
        createdAt: orders.createdAt,
        customerId: orders.customerId,
        customerName: customers.displayName,
        dishes: sql<string>`coalesce((
          select string_agg(s.dish_name_snapshot, ',' order by s.dish_name_snapshot)
          from order_item_selections s where s.order_item_id = ${orderItems.id}
        ), '')`,
        familyName: orderItems.productNameSnapshot,
        id: orders.id,
        offeringId: orderItems.offeringId,
        paidAt: orders.paidAt,
        publicNumber: orders.publicNumber,
        quantityUnits: orderItems.quantityUnits,
        source: orders.source,
        status: orders.status,
        totalMinor: orders.totalMinor,
        variantName: orderItems.variantSnapshot,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .where(
        and(
          eq(orders.salesCycleId, cycle.id),
          ne(orders.status, 'CANCELLED'),
          ...(operatingSiteId ? [eq(orders.operatingSiteId, operatingSiteId)] : []),
        ),
      )
      .orderBy(asc(orders.createdAt));

    type Pedido = {
      createdAt: Date;
      customerId: string;
      customerName: string;
      id: string;
      lines: { firma: string; label: string }[];
      paid: boolean;
      publicNumber: string;
      source: string;
      status: string;
      totalMinor: number;
    };
    const porPedido = new Map<string, Pedido>();
    for (const row of rows) {
      const pedido = porPedido.get(row.id) ?? {
        createdAt: row.createdAt,
        customerId: row.customerId,
        customerName: row.customerName,
        id: row.id,
        lines: [],
        paid: row.paidAt !== null,
        publicNumber: row.publicNumber,
        source: row.source,
        status: row.status,
        totalMinor: row.totalMinor,
      };
      pedido.lines.push({
        firma: `${row.offeringId ?? `${row.familyName}/${row.variantName}`}×${String(row.quantityUnits)}[${row.dishes}]`,
        label: `${`${row.familyName} ${row.variantName}`.trim()} × ${String(row.quantityUnits)}`,
      });
      porPedido.set(row.id, pedido);
    }

    const grupos = new Map<string, Pedido[]>();
    for (const pedido of porPedido.values()) {
      const clave = `${pedido.customerId}|${pedido.lines
        .map((line) => line.firma)
        .sort()
        .join('+')}`;
      grupos.set(clave, [...(grupos.get(clave) ?? []), pedido]);
    }
    return [...grupos.values()]
      .filter((grupo) => grupo.length > 1)
      .map((grupo) => ({
        customerName: grupo[0]?.customerName ?? '',
        orders: grupo.map((pedido) => ({
          createdAt: pedido.createdAt.toISOString(),
          id: pedido.id,
          paid: pedido.paid,
          publicNumber: pedido.publicNumber,
          source: pedido.source,
          status: pedido.status,
          totalMinor: pedido.totalMinor,
        })),
        summary: (grupo[0]?.lines ?? []).map((line) => line.label).join(' + '),
      }));
  }

  /** Los pedidos ya creados por una importación, por su clave "<tanda>:<fila>". */
  public async ordersByImportKeys(keys: readonly string[]) {
    if (keys.length === 0) return [];
    return this.database
      .select({ id: orders.id, importKey: orders.importKey, publicNumber: orders.publicNumber })
      .from(orders)
      .where(inArray(orders.importKey, [...keys]));
  }

  /**
   * Mover un pedido a otra ciudad (cargado por error en la que no era).
   *
   * Decisiones del 2026-10-20: lo pueden hacer los operadores; sólo borradores, confirmados y
   * listos; número nuevo con el prefijo de la ciudad destino; precio y día de reparto se concilian
   * solos con los de esa ciudad; las variedades sólo si hace falta (la misma variedad del menú de
   * la ciudad destino); el resto de los datos no se corrige solo.
   *
   * Con `preview` se calcula todo y no se guarda nada: es lo que muestra el diálogo antes de
   * confirmar.
   */
  public async moveOrderToSite(
    orderId: string,
    input: { addressId?: string | undefined; targetSiteId: string; zoneId?: string | undefined },
    context: OperationsContext,
    preview = false,
  ) {
    return this.inTransactionOrPreview(preview, (transaction) =>
      this.moveOrderInTransaction(transaction, orderId, input, context),
    );
  }

  /**
   * Mover un cliente a otra ciudad: deja la ciudad de origen y pasa a la destino, cada domicilio de
   * la ciudad de origen pasa a una zona de la destino (y vuelve a ubicarse en el mapa), y sus
   * pedidos en borrador, confirmados y listos de esa ciudad se mueven en el mismo acto.
   */
  public async moveCustomerToSite(
    customerId: string,
    input: {
      addressZones?: Readonly<Record<string, string>> | undefined;
      fromSiteId: string;
      preferredZoneId: string;
      targetSiteId: string;
    },
    context: OperationsContext,
    preview = false,
  ) {
    return this.inTransactionOrPreview(preview, async (transaction) => {
      if (input.fromSiteId === input.targetSiteId)
        throw new OperationsConflictError('El cliente ya está en esa ciudad');
      const preferred = await this.zoneOfSite(
        transaction,
        input.preferredZoneId,
        input.targetSiteId,
      );

      await transaction
        .delete(customerOperatingSites)
        .where(
          and(
            eq(customerOperatingSites.customerId, customerId),
            eq(customerOperatingSites.operatingSiteId, input.fromSiteId),
          ),
        );
      await transaction
        .insert(customerOperatingSites)
        .values({
          customerId,
          operatingSiteId: input.targetSiteId,
          preferredZoneId: preferred,
        })
        .onConflictDoUpdate({
          set: { preferredZoneId: preferred, status: 'active', updatedAt: new Date() },
          target: [customerOperatingSites.customerId, customerOperatingSites.operatingSiteId],
        });

      // Los domicilios de la ciudad de origen pasan a una zona de la destino y se vuelven a ubicar.
      const addresses = await transaction
        .select({ id: customerAddresses.id })
        .from(customerAddresses)
        .innerJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
        .where(
          and(
            eq(customerAddresses.customerId, customerId),
            eq(geographicZones.operatingSiteId, input.fromSiteId),
          ),
        );
      for (const address of addresses) {
        const zoneId = await this.zoneOfSite(
          transaction,
          input.addressZones?.[address.id] ?? preferred,
          input.targetSiteId,
        );
        await transaction
          .update(customerAddresses)
          .set({
            geocodingStatus: 'NEEDS_LOCATION',
            geographicZoneId: zoneId,
            latitude: null,
            longitude: null,
            updatedAt: new Date(),
          })
          .where(eq(customerAddresses.id, address.id));
      }

      const open = await transaction
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            eq(orders.customerId, customerId),
            eq(orders.operatingSiteId, input.fromSiteId),
            inArray(orders.status, ['DRAFT', 'CONFIRMED', 'READY']),
          ),
        );
      const moved = [];
      for (const order of open) {
        moved.push(
          await this.moveOrderInTransaction(
            transaction,
            order.id,
            { targetSiteId: input.targetSiteId, zoneId: preferred },
            context,
          ),
        );
      }

      await this.auditCustomerMutation(transaction, customerId, 'customer.moved_site', context, {
        metadata: {
          addresses: addresses.length,
          fromSiteId: input.fromSiteId,
          orders: moved.length,
          targetSiteId: input.targetSiteId,
        },
      });
      return { addresses: addresses.length, orders: moved };
    });
  }

  /**
   * Mover un pedido al período anterior (2026-11-23).
   *
   * Con dos períodos abiertos a la vez, el anterior puede tener repartos pendientes, pero los
   * pedidos nuevos caen en el último. Esto pasa uno al período inmediatamente anterior, y sólo a
   * ése: mover más atrás sería reescribir semanas ya hechas. Con el anterior cerrado no se mueve:
   * la vista previa lo avisa (`closed`) para ofrecer reabrirlo.
   *
   * Como "Mover a otra ciudad": la misma variedad en el menú de ese período, su precio y uno de sus
   * días de reparto (el mismo si existe). Mantiene número, ciudad, cliente, domicilio y cobro.
   */
  public async moveOrderToPreviousPeriod(
    orderId: string,
    context: OperationsContext,
    preview = false,
  ) {
    const [order] = await this.database
      .select({ openAt: salesCycles.openAt })
      .from(orders)
      .innerJoin(salesCycles, eq(salesCycles.id, orders.salesCycleId))
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new OperationsNotFoundError('No se encontró el pedido');
    const [previous] = await this.database
      .select({ id: salesCycles.id })
      .from(salesCycles)
      .where(lt(salesCycles.openAt, order.openAt))
      .orderBy(desc(salesCycles.openAt))
      .limit(1);
    if (!previous) throw new OperationsConflictError('No hay un período anterior a este pedido');
    return this.moveOrderToPeriod(orderId, previous.id, context, preview);
  }

  /**
   * Mover un pedido a otro período, el que se elija (2026-11-30). Reemplaza al "sólo el anterior":
   * a veces cae en uno que no es y hay que llevarlo dos semanas atrás o a la siguiente.
   *
   * `periodsBack` dice a cuántos períodos queda: 1 es el anterior, 0 nunca (es el mismo), negativo
   * hacia adelante. La pantalla avisa cuando son más de dos hacia atrás: es reescribir semanas ya
   * hechas. Un período cerrado no recibe pedidos: la vista previa lo dice (`closed`) para ofrecer
   * reabrirlo.
   */
  public async moveOrderToPeriod(
    orderId: string,
    cycleId: string,
    context: OperationsContext,
    preview = false,
  ) {
    return this.inTransactionOrPreview(preview, async (transaction) => {
      const [order] = await transaction
        .select({
          cycleId: orders.salesCycleId,
          deliveryDate: orders.deliveryDate,
          openAt: salesCycles.openAt,
          operatingSiteId: orders.operatingSiteId,
          paymentExpectation: orders.paymentExpectation,
          publicNumber: orders.publicNumber,
          status: orders.status,
          totalMinor: orders.totalMinor,
        })
        .from(orders)
        .innerJoin(salesCycles, eq(salesCycles.id, orders.salesCycleId))
        .where(eq(orders.id, orderId))
        .limit(1);
      if (!order) throw new OperationsNotFoundError('No se encontró el pedido');
      if (!['DRAFT', 'CONFIRMED', 'READY'].includes(order.status))
        throw new OperationsConflictError(
          'Sólo se mueven pedidos en borrador, confirmados o listos',
        );

      if (cycleId === order.cycleId)
        throw new OperationsConflictError('El pedido ya está en ese período');
      const [previous] = await transaction
        .select({
          alias: salesCycles.alias,
          closeAt: salesCycles.closeAt,
          id: salesCycles.id,
          openAt: salesCycles.openAt,
          status: salesCycles.status,
        })
        .from(salesCycles)
        .where(eq(salesCycles.id, cycleId))
        .limit(1);
      if (!previous) throw new OperationsNotFoundError('No se encontró el período');
      // A cuántos períodos queda: los que hay entre los dos, contando el de destino.
      const backwards = previous.openAt < order.openAt;
      const [between] = await transaction
        .select({ count: sql<number>`count(*)::int` })
        .from(salesCycles)
        .where(
          backwards
            ? and(gte(salesCycles.openAt, previous.openAt), lt(salesCycles.openAt, order.openAt))
            : and(gt(salesCycles.openAt, order.openAt), lte(salesCycles.openAt, previous.openAt)),
        );
      const periodsBack = (backwards ? 1 : -1) * Math.max(1, between?.count ?? 1);
      if (
        await this.cycleClosedIn(transaction, previous.id, order.operatingSiteId, previous.status)
      ) {
        if (preview)
          return {
            closed: true as const,
            cycleAlias: previous.alias,
            cycleId: previous.id,
            periodsBack,
          };
        throw new OperationsConflictError(
          `${previous.alias} está cerrado: reabrilo antes de mover el pedido`,
        );
      }

      // El menú de ese período en la ciudad del pedido; si no tiene uno propio, el general.
      const [menu] = await transaction
        .select({ id: weeklyMenus.id })
        .from(weeklyMenus)
        .where(
          and(
            eq(weeklyMenus.salesCycleId, previous.id),
            eq(weeklyMenus.status, 'PUBLISHED'),
            or(
              eq(weeklyMenus.operatingSiteId, order.operatingSiteId),
              isNull(weeklyMenus.operatingSiteId),
            ),
          ),
        )
        .orderBy(sql`${weeklyMenus.operatingSiteId} is null`)
        .limit(1);
      if (!menu)
        throw new OperationsConflictError(
          `${previous.alias} no tiene un menú publicado para la ciudad de este pedido`,
        );

      const { mapped, missing } = await this.itemsForMenu(transaction, orderId, menu.id, true);
      if (missing.length > 0)
        throw new OperationsConflictError(
          `${previous.alias} no ofrece ${missing.join(', ')}. Cambialo en el pedido antes de moverlo.`,
        );
      const resolvedItems = this.chargeFor(
        isNoCharge(order.paymentExpectation),
        // Sus propias viandas del lote no cuentan como vendidas: si no, un pedido que se lleva
        // lo último de un stock no se podía mover ("quedan 0"), 2026-11-24.
        await this.resolveOrderItems(transaction, menu.id, mapped, order.operatingSiteId, {
          excludeOrderId: orderId,
        }),
      );
      const deliverySettings = await this.getDeliverySettings(order.operatingSiteId, transaction);
      const deliveryDate = resolveDeliveryDate(
        deliveryOptions(
          await this.siteCloseAt(transaction, previous.id, order.operatingSiteId, previous.closeAt),
          deliverySettings.weekdays,
        ),
        order.deliveryDate,
        deliverySettings.defaultWeekday,
      );
      const totalMinor = calculateOrderTotal(resolvedItems.map((item) => item.totalMinor));

      // Cambia el día: sale del reparto y de las rutas, y entra al del día nuevo.
      await transaction.delete(deliveryStops).where(eq(deliveryStops.orderId, orderId));
      await leaveRun(transaction, orderId);
      await transaction.delete(orderItems).where(eq(orderItems.orderId, orderId));
      await this.persistOrderItems(transaction, orderId, resolvedItems);
      await transaction
        .update(orders)
        .set({
          currency: resolvedItems[0]?.currency ?? 'ARS',
          deliveryDate,
          salesCycleId: previous.id,
          totalMinor,
          updatedAt: new Date(),
          weeklyMenuId: menu.id,
        })
        .where(eq(orders.id, orderId));
      if (totalMinor !== order.totalMinor) {
        const problem = await rebalancePaymentParts(transaction, orderId, totalMinor);
        if (problem) throw new OperationsConflictError(problem);
      }
      await assignOrderToRun(transaction, orderId);

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'order.moved_period',
        actor: auditActor(context),
        after: { deliveryDate, salesCycleId: previous.id, totalMinor },
        before: {
          deliveryDate: order.deliveryDate,
          salesCycleId: order.cycleId,
          totalMinor: order.totalMinor,
        },
        correlationId: context.correlationId,
        entityId: orderId,
        entityType: 'order',
        requestId: context.requestId,
        source: context.source,
      });
      return {
        closed: false as const,
        cycleAlias: previous.alias,
        cycleId: previous.id,
        deliveryDate,
        id: orderId,
        periodsBack,
        previousDeliveryDate: order.deliveryDate,
        previousTotalMinor: order.totalMinor,
        publicNumber: order.publicNumber,
        totalMinor,
      };
    });
  }

  /** Corre en una transacción; con `preview`, la deshace al final y devuelve lo calculado. */
  private async inTransactionOrPreview<T>(
    preview: boolean,
    work: (transaction: DatabaseTransaction) => Promise<T>,
  ): Promise<T> {
    let result: T | undefined;
    try {
      await this.database.transaction(async (transaction) => {
        result = await work(transaction);
        if (preview) throw new PreviewRollback();
      });
    } catch (error) {
      if (!(error instanceof PreviewRollback)) translateDatabaseConflict(error);
    }
    return result as T;
  }

  /** La zona, si es de esa ciudad y está activa. */
  private async zoneOfSite(
    transaction: DatabaseTransaction,
    zoneId: string,
    operatingSiteId: string,
  ): Promise<string> {
    const [zone] = await transaction
      .select({ id: geographicZones.id })
      .from(geographicZones)
      .where(
        and(
          eq(geographicZones.id, zoneId),
          eq(geographicZones.operatingSiteId, operatingSiteId),
          eq(geographicZones.active, true),
        ),
      )
      .limit(1);
    if (!zone) throw new OperationsConflictError('La zona elegida no es de la ciudad destino');
    return zone.id;
  }

  /**
   * Los renglones de un pedido, cada uno con la misma variedad en otro menú (otra ciudad u otro
   * período), con sus platos elegidos. Lo que ese menú no ofrece se nombra en `missing`.
   */
  private async itemsForMenu(
    transaction: DatabaseTransaction,
    orderId: string,
    menuId: string,
    // El lote es de una ciudad: al cambiar de ciudad no sigue; al cambiar de período, sí.
    keepStockLots = false,
  ) {
    const items = await transaction
      .select({
        id: orderItems.id,
        name: orderItems.productNameSnapshot,
        quantityUnits: orderItems.quantityUnits,
        variant: orderItems.variantSnapshot,
        stockLotId: orderItems.stockLotId,
        variantId: orderItems.productVariantId,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, orderId));
    const targetOfferings = await transaction
      .select({ id: weeklyMenuOfferings.id, variantId: weeklyMenuOfferings.productVariantId })
      .from(weeklyMenuOfferings)
      .where(
        and(eq(weeklyMenuOfferings.weeklyMenuId, menuId), eq(weeklyMenuOfferings.active, true)),
      );
    const selections = items.length
      ? await transaction
          .select({
            dishName: orderItemSelections.dishNameSnapshot,
            family: orderItemSelections.sourceFamilySnapshot,
            orderItemId: orderItemSelections.orderItemId,
          })
          .from(orderItemSelections)
          .where(
            inArray(
              orderItemSelections.orderItemId,
              items.map((item) => item.id),
            ),
          )
          .orderBy(asc(orderItemSelections.slot))
      : [];
    const missing: string[] = [];
    const mapped = items.flatMap((item) => {
      const target = targetOfferings.find((offering) => offering.variantId === item.variantId);
      if (!target) {
        missing.push(`${item.name} ${item.variant}`);
        return [];
      }
      const own = selections.filter((selection) => selection.orderItemId === item.id);
      const withFamily = own.every((selection) => selection.family);
      return [
        {
          offeringId: target.id,
          quantityUnits: item.quantityUnits,
          ...(keepStockLots && item.stockLotId ? { stockLotId: item.stockLotId } : {}),
          ...(own.length === 0
            ? {}
            : withFamily
              ? {
                  selectedDishes: own.map((selection) => ({
                    dishName: selection.dishName,
                    familyName: selection.family ?? '',
                  })),
                }
              : { selectedDishNames: own.map((selection) => selection.dishName) }),
        },
      ];
    });
    return { mapped, missing };
  }

  private async moveOrderInTransaction(
    transaction: DatabaseTransaction,
    orderId: string,
    input: { addressId?: string | undefined; targetSiteId: string; zoneId?: string | undefined },
    context: OperationsContext,
  ) {
    const [order] = await transaction
      .select({
        closeAt: salesCycles.closeAt,
        customerId: orders.customerId,
        cycleId: orders.salesCycleId,
        deliveryAddress: orders.deliveryAddressSnapshot,
        deliveryAddressId: orders.deliveryAddressId,
        deliveryDate: orders.deliveryDate,
        operatingSiteId: orders.operatingSiteId,
        publicNumber: orders.publicNumber,
        status: orders.status,
        totalMinor: orders.totalMinor,
      })
      .from(orders)
      .innerJoin(salesCycles, eq(salesCycles.id, orders.salesCycleId))
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new OperationsNotFoundError('No se encontró el pedido');
    if (order.operatingSiteId === input.targetSiteId)
      throw new OperationsConflictError('El pedido ya es de esa ciudad');
    if (!['DRAFT', 'CONFIRMED', 'READY'].includes(order.status))
      throw new OperationsConflictError('Sólo se mueven pedidos en borrador, confirmados o listos');

    // El menú del mismo período en la ciudad destino.
    const [menu] = await transaction
      .select({ id: weeklyMenus.id })
      .from(weeklyMenus)
      .where(
        and(
          eq(weeklyMenus.salesCycleId, order.cycleId),
          eq(weeklyMenus.operatingSiteId, input.targetSiteId),
          eq(weeklyMenus.status, 'PUBLISHED'),
        ),
      )
      .limit(1);
    if (!menu)
      throw new OperationsConflictError(
        'La ciudad destino no tiene un menú publicado para el período de este pedido',
      );

    // Cada renglón, con la misma variedad en el menú de la ciudad destino.
    const { mapped, missing } = await this.itemsForMenu(transaction, orderId, menu.id);
    if (missing.length > 0)
      throw new OperationsConflictError(
        `La ciudad destino no ofrece ${missing.join(', ')} en ese período. Cambialo en el pedido antes de moverlo.`,
      );

    // El domicilio: el elegido, el mismo si ya es de la ciudad destino, o la zona elegida.
    let addressId: string | null = null;
    let zoneId: string | null = null;
    if (input.addressId) {
      const [address] = await transaction
        .select({ id: customerAddresses.id, zoneId: customerAddresses.geographicZoneId })
        .from(customerAddresses)
        .innerJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
        .where(
          and(
            eq(customerAddresses.id, input.addressId),
            eq(customerAddresses.customerId, order.customerId),
            eq(geographicZones.operatingSiteId, input.targetSiteId),
          ),
        )
        .limit(1);
      if (!address)
        throw new OperationsConflictError('El domicilio elegido no es de la ciudad destino');
      addressId = address.id;
      zoneId = address.zoneId;
    } else if (order.deliveryAddressId) {
      const [address] = await transaction
        .select({ zoneId: customerAddresses.geographicZoneId })
        .from(customerAddresses)
        .innerJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
        .where(
          and(
            eq(customerAddresses.id, order.deliveryAddressId),
            eq(geographicZones.operatingSiteId, input.targetSiteId),
          ),
        )
        .limit(1);
      if (address) {
        addressId = order.deliveryAddressId;
        zoneId = address.zoneId;
      }
    }
    if (!zoneId && input.zoneId) {
      zoneId = await this.zoneOfSite(transaction, input.zoneId, input.targetSiteId);
    }

    // Precio y día de reparto, los de la ciudad destino.
    const [moved] = await transaction
      .select({ paymentExpectation: orders.paymentExpectation })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    const resolvedItems = this.chargeFor(
      isNoCharge(moved?.paymentExpectation ?? ''),
      await this.resolveOrderItems(transaction, menu.id, mapped, input.targetSiteId),
    );
    const deliverySettings = await this.getDeliverySettings(input.targetSiteId, transaction);
    const deliveryDate = resolveDeliveryDate(
      deliveryOptions(
        await this.siteCloseAt(transaction, order.cycleId, input.targetSiteId, order.closeAt),
        deliverySettings.weekdays,
      ),
      order.deliveryDate,
      deliverySettings.defaultWeekday,
    );
    const totalMinor = calculateOrderTotal(resolvedItems.map((item) => item.totalMinor));
    const publicNumber = await this.nextPublicNumber(transaction, input.targetSiteId);

    // El cliente también pasa a estar en la ciudad destino: si no, no aparece en su lista.
    await transaction
      .insert(customerOperatingSites)
      .values({ customerId: order.customerId, operatingSiteId: input.targetSiteId })
      .onConflictDoNothing();

    // Sale del reparto y de las rutas de la ciudad de origen.
    await transaction.delete(deliveryStops).where(eq(deliveryStops.orderId, orderId));
    await leaveRun(transaction, orderId);
    await transaction.delete(orderItems).where(eq(orderItems.orderId, orderId));
    await this.persistOrderItems(transaction, orderId, resolvedItems);
    await transaction
      .update(orders)
      .set({
        currency: resolvedItems[0]?.currency ?? 'ARS',
        deliveryAddressId: addressId,
        deliveryDate,
        geographicZoneId: zoneId,
        operatingSiteId: input.targetSiteId,
        publicNumber,
        totalMinor,
        updatedAt: new Date(),
        weeklyMenuId: menu.id,
      })
      .where(eq(orders.id, orderId));
    // Con otro precio, la última parte de un pago dividido se lleva la diferencia (2026-11-17).
    if (totalMinor !== order.totalMinor) {
      const problem = await rebalancePaymentParts(transaction, orderId, totalMinor);
      if (problem) throw new OperationsConflictError(problem);
    }
    await assignOrderToRun(transaction, orderId);

    const audit = new AuditService(new PostgresAuditSink(transaction));
    await audit.record({
      action: 'order.moved_site',
      actor: auditActor(context),
      after: { deliveryDate, operatingSiteId: input.targetSiteId, publicNumber, totalMinor },
      before: {
        deliveryDate: order.deliveryDate,
        operatingSiteId: order.operatingSiteId,
        publicNumber: order.publicNumber,
        totalMinor: order.totalMinor,
      },
      correlationId: context.correlationId,
      entityId: orderId,
      entityType: 'order',
      requestId: context.requestId,
      source: context.source,
    });
    return {
      deliveryDate,
      id: orderId,
      previousDeliveryDate: order.deliveryDate,
      previousPublicNumber: order.publicNumber,
      previousTotalMinor: order.totalMinor,
      publicNumber,
      totalMinor,
    };
  }

  public async deleteOrder(orderId: string, reason: string, context: OperationsContext) {
    return this.database.transaction((transaction) =>
      this.deleteOrderIn(transaction, orderId, reason, context),
    );
  }

  /**
   * Borrar varios pedidos de una vez (2026-11-17), como se borran varios mails: se tildan en la
   * lista y se borran con un solo motivo para todos. Todo o nada: si uno no se puede borrar, no se
   * borra ninguno, y cada pedido deja su propio evento de auditoría con ese motivo.
   */
  public async deleteOrders(
    orderIds: readonly string[],
    reason: string,
    context: OperationsContext,
  ) {
    const ids = [...new Set(orderIds)];
    return this.database.transaction(async (transaction) => {
      const deleted: { collectedMinor: number; publicNumber: string }[] = [];
      for (const orderId of ids) {
        deleted.push(
          await this.deleteOrderIn(transaction, orderId, reason, context, { bulk: ids.length }),
        );
      }
      return {
        collectedMinor: deleted.reduce((sum, order) => sum + order.collectedMinor, 0),
        count: deleted.length,
        publicNumbers: deleted.map((order) => order.publicNumber),
      };
    });
  }

  private async deleteOrderIn(
    transaction: DatabaseTransaction,
    orderId: string,
    reason: string,
    context: OperationsContext,
    /** Si vino de un borrado de varios: cuántos eran. */
    batch?: { bulk: number },
  ) {
    const [existing] = await transaction
      .select({
        customerDisplayName: customers.displayName,
        customerId: orders.customerId,
        deliveryDate: orders.deliveryDate,
        id: orders.id,
        operatingSiteId: orders.operatingSiteId,
        paidAt: orders.paidAt,
        publicNumber: orders.publicNumber,
        status: orders.status,
        totalMinor: orders.totalMinor,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!existing) throw new OperationsNotFoundError('No se encontró el pedido');

    const [cobrado] = await transaction
      .select({ total: sql<number>`coalesce(sum(${cashCollections.amountMinor}), 0)::int` })
      .from(cashCollections)
      .where(eq(cashCollections.orderId, orderId));

    const audit = new AuditService(new PostgresAuditSink(transaction));
    await audit.record({
      action: 'order.deleted',
      actor: auditActor(context),
      before: {
        collectedMinor: cobrado?.total ?? 0,
        customerDisplayName: existing.customerDisplayName,
        customerId: existing.customerId,
        deliveryDate: existing.deliveryDate,
        paidAt: existing.paidAt?.toISOString() ?? null,
        publicNumber: existing.publicNumber,
        status: existing.status,
        totalMinor: existing.totalMinor,
      },
      correlationId: context.correlationId,
      entityId: orderId,
      entityType: 'order',
      metadata: { ...(batch ? { bulk: batch.bulk } : {}), reason: reason.trim() || null },
      requestId: context.requestId,
      source: context.source,
    });

    const cobros = await transaction
      .select({ id: cashCollections.id })
      .from(cashCollections)
      .where(eq(cashCollections.orderId, orderId));
    if (cobros.length > 0) {
      await transaction.delete(cashSettlements).where(
        inArray(
          cashSettlements.collectionId,
          cobros.map(({ id }) => id),
        ),
      );
    }
    await transaction.delete(cashCollections).where(eq(cashCollections.orderId, orderId));
    await transaction
      .delete(transferReconciliations)
      .where(eq(transferReconciliations.orderId, orderId));
    await transaction.delete(deliveryStops).where(eq(deliveryStops.orderId, orderId));
    // Sin clave foránea, así que no cae solo: ver el comentario de `manual_notices`.
    await transaction.delete(manualNotices).where(eq(manualNotices.orderId, orderId));
    await leaveRun(transaction, orderId);
    await transaction.delete(orders).where(eq(orders.id, orderId));

    return {
      collectedMinor: cobrado?.total ?? 0,
      publicNumber: existing.publicNumber,
    };
  }

  public async transitionOrder(
    orderId: string,
    targetStatus: OrderStatus,
    reason: string | undefined,
    confirmedReversal: boolean,
    allowCycleOverride: boolean,
    context: OperationsContext,
    /** Only meaningful when cancelling: which category of cancellation this is. */
    cancellation?: {
      notes?: string | undefined;
      reasonId?: string | undefined;
      /** Las viandas ya se cocinaron: pasan al stock (2026-10-25). */
      toStock?: boolean | undefined;
    },
  ) {
    await this.database.transaction(async (transaction) => {
      const [current] = await transaction
        .select({
          cancelledToStock: orders.cancelledToStock,
          closeAt: salesCycles.closeAt,
          cycleStatus: salesCycles.status,
          operatingSiteId: orders.operatingSiteId,
          salesCycleId: orders.salesCycleId,
          status: orders.status,
        })
        .from(orders)
        .innerJoin(salesCycles, eq(salesCycles.id, orders.salesCycleId))
        .where(eq(orders.id, orderId))
        .limit(1);
      if (!current) throw new OperationsNotFoundError('No se encontró el pedido');

      const fromStatus = current.status as OrderStatus;
      // El cierre de la ciudad del pedido, que puede no ser el de la semana (2026-11-16).
      const closeAt = await this.siteCloseAt(
        transaction,
        current.salesCycleId,
        current.operatingSiteId,
        current.closeAt,
      );
      const cycleLocked =
        new Date() >= closeAt ||
        (await this.cycleClosedIn(
          transaction,
          current.salesCycleId,
          current.operatingSiteId,
          current.cycleStatus,
        ));
      /*
       * El motivo de una cancelación es el que se eligió de la lista, más el detalle si lo hay.
       *
       * La pantalla de cancelar manda el motivo elegido (`reasonId`) y no un texto, y la regla pedía
       * un texto: cancelar con motivo y detalle cargados fallaba con "require an operational
       * reason".
       */
      let effectiveReason = reason?.trim() || cancellation?.notes?.trim() || undefined;
      if (!effectiveReason && cancellation?.reasonId) {
        const [chosen] = await transaction
          .select({ displayName: cancellationReasons.displayName })
          .from(cancellationReasons)
          .where(eq(cancellationReasons.id, cancellation.reasonId))
          .limit(1);
        effectiveReason = chosen?.displayName;
      }
      assertOrderTransitionPolicy({
        allowCycleOverride,
        confirmedReversal,
        cycleLocked,
        from: fromStatus,
        reason: effectiveReason,
        to: targetStatus,
      });
      // Sólo lo que ya se cocinó puede pasar al stock: confirmado, listo o entregado.
      const toStock =
        targetStatus === 'CANCELLED' &&
        cancellation?.toStock === true &&
        ['CONFIRMED', 'READY', 'DELIVERED'].includes(fromStatus);

      await transaction
        .update(orders)
        .set({
          status: targetStatus,
          updatedAt: new Date(),
          // Cleared on any move away from CANCELLED, so a reinstated order doesn't keep claiming
          // it was cancelled for a reason that no longer applies.
          ...(targetStatus === 'CANCELLED'
            ? {
                cancellationNotes: cancellation?.notes ?? reason ?? null,
                cancellationReasonId: cancellation?.reasonId ?? null,
                cancelledToStock: toStock,
              }
            : { cancellationNotes: null, cancellationReasonId: null, cancelledToStock: false }),
        })
        .where(eq(orders.id, orderId));
      // Las viandas de un pedido cancelado ya cocinado van al stock; al reactivarlo, vuelven.
      const order = {
        closeAt,
        id: orderId,
        operatingSiteId: current.operatingSiteId,
        salesCycleId: current.salesCycleId,
      };
      if (toStock) await this.cancelledOrderToStock(transaction, order, context);
      else if (fromStatus === 'CANCELLED' && current.cancelledToStock)
        await this.reactivatedOrderFromStock(transaction, order);
      // Cancelado sale de su reparto; si se reactiva, vuelve al de su fecha.
      if (targetStatus === 'CANCELLED') await leaveRun(transaction, orderId);
      else if (fromStatus === 'CANCELLED') await assignOrderToRun(transaction, orderId);
      await transaction.insert(orderStatusHistory).values({
        actorUserId: context.actorUserId,
        fromStatus,
        orderId,
        reason,
        toStatus: targetStatus,
      });

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'order.status_changed',
        actor: auditActor(context),
        after: { status: targetStatus },
        before: { status: fromStatus },
        correlationId: context.correlationId,
        entityId: orderId,
        entityType: 'order',
        metadata: { cycleOverride: cycleLocked && allowCycleOverride },
        ...(reason ? { metadata: { reason } } : {}),
        requestId: context.requestId,
        source: context.source,
      });
      await appendDomainEvent(transaction, {
        aggregateId: orderId,
        aggregateType: 'order',
        correlationId: context.correlationId,
        name: `ORDER_${targetStatus}`,
        payload: { orderId },
      });
    });

    const order = await this.loadOrder(this.database, orderId);
    if (!order) throw new OperationsNotFoundError('No se encontró el pedido');
    return order;
  }

  // Shared by kitchenSummary (aggregated by variety) and the label generator (expanded one entry
  // per physical unit) — same source lines, two different shapes built from them. `orderId` narrows
  // to a single order for the per-order "reimprimir etiquetas" flow; `cycleId`/`operatingSiteId`
  // narrow to a whole production run, same bounding as ADR-028.
  private async loadKitchenLines(
    filter:
      | {
          cycleId: string;
          /** Sólo los pedidos de un reparto: cocina y etiquetas de esa salida. */
          deliveryRunId?: string | undefined;
          /**
           * Sumar los pedidos cancelados que pasaron a stock (2026-11-14). Se cocinan igual: sólo
           * cambió para quién. Para la producción sí; para las etiquetas no, que llevarían el
           * nombre de quien ya no lo recibe.
           */
          includeSentToStock?: boolean | undefined;
          /**
           * Sumar las viandas del stock que llevan etiqueta con el nombre de quien las compra
           * (2026-11-28). Sólo para las etiquetas de vianda: no se cocinan de nuevo.
           */
          namedStock?: boolean | undefined;
          /** Sólo esas viandas del stock con nombre: los Especiales de Cocina (2026-11-30). */
          onlyNamedStock?: boolean | undefined;
          operatingSiteId?: string | null | undefined;
          zone?: string | undefined;
        }
      | { orderId: string },
  ): Promise<readonly (KitchenSourceLine & { orderId: string })[]> {
    const lines = await this.database
      .select({
        // Derived from the catalog rather than compared against a variety name. A line whose variant
        // was since removed falls back to its own composition, which is still correct.
        composable: sql<boolean>`coalesce(${productFamilies.kind} = 'COMPOSABLE', false)`,
        customerDisplayName: customers.displayName,
        // La etiqueta puede querer mostrar la fecha y la zona: viajan siempre y Ajustes decide si
        // se imprimen. Un dato que no llega hasta acá no se puede activar sin volver al backend.
        deliveryDate: orders.deliveryDate,
        deliveryZone: addressZone,
        familyAbbreviation: productFamilies.abbreviation,
        familyName: orderItems.productNameSnapshot,
        // Para buscarle los platos a una variedad estándar: son los del menú de esa oferta.
        offeringId: orderItems.offeringId,
        orderId: orders.id,
        orderItemId: orderItems.id,
        orderPublicNumber: orders.publicNumber,
        // Para separar lo vendido del stock (venta de oportunidad): ya se cocinó como stock.
        orderSource: orders.source,
        orderStatus: orders.status,
        quantityUnits: orderItems.quantityUnits,
        // Del stock de un período anterior: de cuál ("Noviembre 2"). Null si se cocina ahora.
        stockLabel: sql<
          string | null
        >`(select sc.alias from stock_lots sl join sales_cycles sc on sc.id = sl.sales_cycle_id where sl.id = ${orderItems.stockLotId})`,
        variantName: orderItems.variantSnapshot,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .leftJoin(customerAddresses, eq(customerAddresses.id, orders.deliveryAddressId))
      .leftJoin(geographicZones, eq(geographicZones.id, customerAddresses.geographicZoneId))
      .leftJoin(productVariants, eq(productVariants.id, orderItems.productVariantId))
      .leftJoin(productFamilies, eq(productFamilies.id, productVariants.productFamilyId))
      .where(
        'orderId' in filter
          ? eq(orders.id, filter.orderId)
          : and(
              eq(orders.salesCycleId, filter.cycleId),
              ...(filter.operatingSiteId
                ? [eq(orders.operatingSiteId, filter.operatingSiteId)]
                : []),
              // Imprimir por zona: cocina termina una zona entera y la etiqueta de esa tanda es lo
              // único que hace falta, no las ciento cincuenta del ciclo.
              ...(filter.zone ? [eq(addressZone, filter.zone)] : []),
              ...(filter.deliveryRunId ? [eq(orders.deliveryRunId, filter.deliveryRunId)] : []),
              filter.includeSentToStock
                ? or(
                    inArray(orders.status, ['CONFIRMED', 'READY', 'DELIVERED']),
                    and(eq(orders.status, 'CANCELLED'), eq(orders.cancelledToStock, true)),
                  )
                : inArray(orders.status, ['CONFIRMED', 'READY', 'DELIVERED']),
              // Lo que sale de un lote de stock ya está cocinado: no se cocina. La etiqueta con
              // el nombre de quien lo compra, sí (salvo que se haya desmarcado en el ítem).
              filter.onlyNamedStock
                ? and(isNotNull(orderItems.stockLotId), eq(orderItems.nameLabel, true))
                : filter.namedStock
                  ? or(isNull(orderItems.stockLotId), eq(orderItems.nameLabel, true))
                  : isNull(orderItems.stockLotId),
            ),
      )
      .orderBy(asc(orders.publicNumber));
    const selections =
      lines.length === 0
        ? []
        : await this.database
            .select({
              dishName: orderItemSelections.dishNameSnapshot,
              orderItemId: orderItemSelections.orderItemId,
              slot: orderItemSelections.slot,
              sourceFamily: orderItemSelections.sourceFamilySnapshot,
              sourceSlot: orderItemSelections.sourceSlot,
            })
            .from(orderItemSelections)
            .where(
              inArray(
                orderItemSelections.orderItemId,
                lines.map(({ orderItemId }) => orderItemId),
              ),
            )
            .orderBy(asc(orderItemSelections.slot));
    const instructions =
      lines.length === 0
        ? []
        : await this.database
            .select({
              instruction: orderDietaryInstructions.instruction,
              orderId: orderDietaryInstructions.orderId,
            })
            .from(orderDietaryInstructions)
            .where(
              inArray(orderDietaryInstructions.orderId, [
                ...new Set(lines.map(({ orderId }) => orderId)),
              ]),
            );

    /*
     * Los platos fijos de cada variedad, por si se imprime una etiqueta por plato.
     *
     * Un Intuitivo lleva los que eligió el cliente; una variedad estándar, los cinco que el menú de
     * la semana define para esa oferta, y esos viven en otra tabla. Se piden en una sola consulta
     * para todas las ofertas de la tanda: una por renglón serían cientos.
     */
    const ofertas = [
      ...new Set(lines.map((line) => line.offeringId).filter((id): id is string => id !== null)),
    ];
    const platosDeOferta =
      ofertas.length === 0
        ? []
        : await this.database
            .select({
              dishName: weeklyMenuItems.dishName,
              offeringId: weeklyMenuItems.offeringId,
            })
            .from(weeklyMenuItems)
            .where(inArray(weeklyMenuItems.offeringId, ofertas))
            .orderBy(asc(weeklyMenuItems.slot));

    return lines.map((line) => {
      const own = selections.filter((selection) => selection.orderItemId === line.orderItemId);
      const dishSelections = own.map((selection) => selection.dishName);
      const dishSources = own.map((selection) =>
        selection.sourceFamily !== null && selection.sourceSlot !== null
          ? { familyName: selection.sourceFamily, slot: selection.sourceSlot }
          : null,
      );
      return {
        ...line,
        // Un pedido que pasó a stock se sigue cocinando, pero ya no es de ese cliente.
        customerDisplayName:
          line.orderStatus === 'CANCELLED'
            ? `Stock (era de ${line.customerDisplayName})`
            : line.customerDisplayName,
        dietaryInstructions: instructions
          .filter((instruction) => instruction.orderId === line.orderId)
          .map((instruction) => instruction.instruction),
        // Lo que esta vianda lleva adentro: lo elegido si es un Intuitivo, el menú de la oferta si
        // es una variedad estándar.
        dishes:
          dishSelections.length > 0
            ? dishSelections
            : platosDeOferta
                .filter((plato) => plato.offeringId === line.offeringId)
                .map((plato) => plato.dishName),
        dishSelections,
        dishSources,
      };
    });
  }

  /** Los pedidos que entran en la planilla de cocina, cada uno con lo que lleva en texto. */
  private async kitchenSheetOrders(
    cycleId: string,
    operatingSiteId: string | null,
  ): Promise<KitchenSheetOrder[]> {
    const lines = await this.loadKitchenLines({
      cycleId,
      includeSentToStock: true,
      operatingSiteId,
    });
    const byOrder = new Map<string, KitchenSheetOrder>();
    for (const line of lines) {
      // Lo vendido del stock no se cocina: tampoco va en la planilla.
      if (line.orderSource === 'opportunity_sale') continue;
      const entry = byOrder.get(line.orderId) ?? {
        customerName: line.customerDisplayName,
        lines: [],
        orderId: line.orderId,
        publicNumber: line.orderPublicNumber,
      };
      const dishes = line.dishSelections.length > 0 ? `: ${line.dishSelections.join(' · ')}` : '';
      entry.lines.push(
        `${line.familyName} ${line.variantName} × ${String(line.quantityUnits)}${dishes}`,
      );
      byOrder.set(line.orderId, entry);
    }
    return [...byOrder.values()];
  }

  /**
   * Anota una planilla de cocina que salió (2026-10-28): con qué pedidos y con qué contenido, para
   * ver después qué cambió y volver a bajarla igual. Ver `kitchenSheets` en el esquema.
   */
  public async recordKitchenSheet(
    cycleId: string,
    operatingSiteId: string | null,
    format: string,
    report: Record<string, unknown>,
    context: OperationsContext,
  ) {
    const sheetOrders = await this.kitchenSheetOrders(cycleId, operatingSiteId);
    await this.database.insert(kitchenSheets).values({
      actorUserId: context.actorUserId ?? null,
      format,
      operatingSiteId,
      orders: sheetOrders,
      report,
      salesCycleId: cycleId,
    });
  }

  /**
   * Las planillas que salieron de un período y qué cambió desde la última (2026-10-28): pedidos
   * nuevos, pedidos que ya no están (con su estado: un cancelado ya cocinado tiene que ir al stock)
   * y pedidos que cambiaron lo que llevan.
   */
  public async listKitchenSheets(cycleId: string, operatingSiteId: string | null) {
    const sheets = await this.database
      .select({
        actorName: users.displayName,
        createdAt: kitchenSheets.createdAt,
        format: kitchenSheets.format,
        id: kitchenSheets.id,
        orders: kitchenSheets.orders,
      })
      .from(kitchenSheets)
      .leftJoin(users, eq(users.id, kitchenSheets.actorUserId))
      .where(
        and(
          eq(kitchenSheets.salesCycleId, cycleId),
          operatingSiteId
            ? eq(kitchenSheets.operatingSiteId, operatingSiteId)
            : isNull(kitchenSheets.operatingSiteId),
        ),
      )
      .orderBy(desc(kitchenSheets.createdAt));
    const items = sheets.map((sheet) => ({
      actorName: sheet.actorName ?? null,
      createdAt: sheet.createdAt,
      format: sheet.format,
      id: sheet.id,
      orderCount: sheet.orders.length,
    }));
    const last = sheets[0];
    if (!last) return { changes: null, items };

    const now = await this.kitchenSheetOrders(cycleId, operatingSiteId);
    const before = new Map(last.orders.map((order) => [order.orderId, order]));
    const after = new Map(now.map((order) => [order.orderId, order]));
    const added = now.filter((order) => !before.has(order.orderId));
    const changed = now
      .filter((order) => {
        const previous = before.get(order.orderId);
        return previous && previous.lines.join('|') !== order.lines.join('|');
      })
      .map((order) => ({ ...order, before: before.get(order.orderId)?.lines ?? [] }));
    const gone = last.orders.filter((order) => !after.has(order.orderId));
    const states =
      gone.length === 0
        ? []
        : await this.database
            .select({
              cancelledToStock: orders.cancelledToStock,
              id: orders.id,
              status: orders.status,
            })
            .from(orders)
            .where(
              inArray(
                orders.id,
                gone.map((order) => order.orderId),
              ),
            );
    const removed = gone.map((order) => {
      const state = states.find((row) => row.id === order.orderId);
      return {
        ...order,
        cancelledToStock: state?.cancelledToStock ?? false,
        // Null: el pedido se borró.
        status: state?.status ?? null,
      };
    });
    return {
      changes: {
        added,
        changed,
        removed,
        since: { actorName: last.actorName ?? null, createdAt: last.createdAt, id: last.id },
      },
      items,
    };
  }

  /** Lo que se usó para armar una planilla que ya salió: para volver a bajarla igual. */
  public async kitchenSheetReport(sheetId: string) {
    const [sheet] = await this.database
      .select({
        createdAt: kitchenSheets.createdAt,
        report: kitchenSheets.report,
        salesCycleId: kitchenSheets.salesCycleId,
      })
      .from(kitchenSheets)
      .where(eq(kitchenSheets.id, sheetId))
      .limit(1);
    if (!sheet) throw new OperationsNotFoundError('No se encontró esa planilla');
    return sheet;
  }

  /**
   * Si un pedido ya salió en una planilla de cocina, y si al cancelarlo pasó al stock
   * (2026-10-28). Lo usa el diálogo de cancelar para avisar y la ficha para ofrecer pasarlo.
   */
  public async orderKitchenStatus(orderId: string) {
    const [order] = await this.database
      .select({
        cancelledToStock: orders.cancelledToStock,
        salesCycleId: orders.salesCycleId,
        status: orders.status,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new OperationsNotFoundError('No se encontró el pedido');
    const [sheet] = await this.database
      .select({ createdAt: kitchenSheets.createdAt })
      .from(kitchenSheets)
      .where(
        and(
          eq(kitchenSheets.salesCycleId, order.salesCycleId),
          sql`${kitchenSheets.orders} @> ${JSON.stringify([{ orderId }])}::jsonb`,
        ),
      )
      .orderBy(desc(kitchenSheets.createdAt))
      .limit(1);
    return {
      cancelledToStock: order.cancelledToStock,
      sentToKitchenAt: sheet?.createdAt ?? null,
      status: order.status,
    };
  }

  /**
   * Pasar al stock un pedido que ya está cancelado (2026-10-28). Para cuando se canceló sin tildar
   * "Pasar las viandas a stock" y después se supo que ya estaba cocinado: el mismo lote que se
   * habría armado al cancelar, atado al pedido.
   */
  public async cancelledOrderToStockLater(orderId: string, context: OperationsContext) {
    await this.database.transaction(async (transaction) => {
      const [current] = await transaction
        .select({
          cancelledToStock: orders.cancelledToStock,
          closeAt: salesCycles.closeAt,
          operatingSiteId: orders.operatingSiteId,
          salesCycleId: orders.salesCycleId,
          status: orders.status,
        })
        .from(orders)
        .innerJoin(salesCycles, eq(salesCycles.id, orders.salesCycleId))
        .where(eq(orders.id, orderId))
        .limit(1);
      if (!current) throw new OperationsNotFoundError('No se encontró el pedido');
      if (current.status !== 'CANCELLED')
        throw new OperationsConflictError('Sólo un pedido cancelado pasa al stock.');
      if (current.cancelledToStock)
        throw new OperationsConflictError('Los menús de este pedido ya están en el stock.');
      await transaction
        .update(orders)
        .set({ cancelledToStock: true, updatedAt: new Date() })
        .where(eq(orders.id, orderId));
      await this.cancelledOrderToStock(
        transaction,
        {
          closeAt: await this.siteCloseAt(
            transaction,
            current.salesCycleId,
            current.operatingSiteId,
            current.closeAt,
          ),
          id: orderId,
          operatingSiteId: current.operatingSiteId,
          salesCycleId: current.salesCycleId,
        },
        context,
      );
      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'order.cancelled_to_stock',
        actor: auditActor(context),
        after: { cancelledToStock: true },
        before: { cancelledToStock: false },
        correlationId: context.correlationId,
        entityId: orderId,
        entityType: 'order',
        metadata: {},
        requestId: context.requestId,
        source: context.source,
      });
    });
  }

  // Production is bounded by the operation (ADR-028): a global scope consolidates every operation,
  // a concrete one cooks only its own demand.
  /** Las fechas propias de una ciudad en una semana, si tiene alguna. */
  private async siteDatesOf(
    executor: Pick<Database, 'select'>,
    cycleId: string,
    operatingSiteId: string | null,
  ): Promise<(OwnCycleDates & { closedAt: Date | null }) | undefined> {
    if (!operatingSiteId) return undefined;
    const [row] = await executor
      .select({
        closeAt: salesCycleSiteDates.closeAt,
        closedAt: salesCycleSiteDates.closedAt,
        openAt: salesCycleSiteDates.openAt,
        partialKitchenCutoffAt: salesCycleSiteDates.partialKitchenCutoffAt,
      })
      .from(salesCycleSiteDates)
      .where(
        and(
          eq(salesCycleSiteDates.salesCycleId, cycleId),
          eq(salesCycleSiteDates.operatingSiteId, operatingSiteId),
        ),
      )
      .limit(1);
    return row;
  }

  /**
   * Si un período está cerrado para una ciudad (2026-12-17): porque cerró ella o porque cerró la
   * semana entera. Sin ciudad, sólo lo segundo: con una abierta, la semana sigue.
   */
  private async cycleClosedIn(
    executor: Pick<Database, 'select'>,
    cycleId: string,
    operatingSiteId: string | null,
    weekStatus: string,
  ) {
    if (weekStatus === 'CLOSED') return true;
    return Boolean((await this.siteDatesOf(executor, cycleId, operatingSiteId))?.closedAt);
  }

  /** El cierre de una semana en una ciudad: el propio, o el de la semana. */
  private async siteCloseAt(
    executor: Pick<Database, 'select'>,
    cycleId: string,
    operatingSiteId: string | null,
    weekCloseAt: Date,
  ) {
    return (await this.siteDatesOf(executor, cycleId, operatingSiteId))?.closeAt ?? weekCloseAt;
  }

  /** Todas las fechas propias de las ciudades, por semana y ciudad, con el nombre de la ciudad. */
  private async allSiteDates(executor: Pick<Database, 'select'> = this.database) {
    const rows = await executor
      .select({
        closeAt: salesCycleSiteDates.closeAt,
        closedAt: salesCycleSiteDates.closedAt,
        cycleId: salesCycleSiteDates.salesCycleId,
        openAt: salesCycleSiteDates.openAt,
        operatingSiteId: salesCycleSiteDates.operatingSiteId,
        operatingSiteName: operatingSites.displayName,
        partialKitchenCutoffAt: salesCycleSiteDates.partialKitchenCutoffAt,
      })
      .from(salesCycleSiteDates)
      .innerJoin(operatingSites, eq(operatingSites.id, salesCycleSiteDates.operatingSiteId));
    return new Map(rows.map((row) => [siteDatesKey(row.cycleId, row.operatingSiteId), row]));
  }

  /**
   * La producción de un período. Cerrado, es la planilla tal como quedó al cerrarlo (2026-11-14):
   * lo que pasa después —un pedido que se cancela, stock que se vende— ya no cambia lo que se
   * cocinó. Reabrirlo la vuelve a calcular en vivo, y cerrarlo otra vez la congela de nuevo.
   */
  public async kitchenSummary(
    cycleId: string,
    operatingSiteId?: string | null,
    deliveryRunId?: string,
  ) {
    if (!deliveryRunId) {
      const frozen = await this.frozenKitchenSummary(cycleId, operatingSiteId ?? null);
      if (frozen) return frozen;
    }
    return this.liveKitchenSummary(cycleId, operatingSiteId, deliveryRunId);
  }

  /** La planilla congelada al cerrar, o null si el período está abierto. */
  private async frozenKitchenSummary(cycleId: string, operatingSiteId: string | null) {
    const [cycle] = await this.database
      .select({ status: salesCycles.status })
      .from(salesCycles)
      .where(eq(salesCycles.id, cycleId))
      .limit(1);
    if (
      !cycle ||
      !(await this.cycleClosedIn(this.database, cycleId, operatingSiteId, cycle.status))
    )
      return null;
    const [sheet] = await this.database
      .select({ createdAt: kitchenSheets.createdAt, report: kitchenSheets.report })
      .from(kitchenSheets)
      .where(
        and(
          eq(kitchenSheets.salesCycleId, cycleId),
          eq(kitchenSheets.format, CLOSING_SHEET_FORMAT),
          operatingSiteId
            ? eq(kitchenSheets.operatingSiteId, operatingSiteId)
            : isNull(kitchenSheets.operatingSiteId),
        ),
      )
      .orderBy(desc(kitchenSheets.createdAt))
      .limit(1);
    if (sheet) {
      return {
        ...(sheet.report as unknown as Awaited<
          ReturnType<PostgresOperationsService['liveKitchenSummary']>
        >),
        frozenAt: sheet.createdAt,
      };
    }
    // Cerrado antes de que existiera el congelado: se congela ahora, para que deje de moverse.
    const created = await this.freezeKitchenSheet(cycleId, operatingSiteId, null);
    return { ...created.report, frozenAt: created.createdAt };
  }

  /** Guarda la planilla de producción de un período como quedó al cerrarlo. */
  private async freezeKitchenSheet(
    cycleId: string,
    operatingSiteId: string | null,
    actorUserId: string | null,
  ) {
    const report = await this.liveKitchenSummary(cycleId, operatingSiteId);
    const sheetOrders = await this.kitchenSheetOrders(cycleId, operatingSiteId);
    const [row] = await this.database
      .insert(kitchenSheets)
      .values({
        actorUserId,
        format: CLOSING_SHEET_FORMAT,
        operatingSiteId,
        orders: sheetOrders,
        report: JSON.parse(JSON.stringify(report)) as Record<string, unknown>,
        salesCycleId: cycleId,
      })
      .returning({ createdAt: kitchenSheets.createdAt });
    return { createdAt: row?.createdAt ?? new Date(), report };
  }

  private async liveKitchenSummary(
    cycleId: string,
    operatingSiteId?: string | null,
    deliveryRunId?: string,
  ) {
    const [cycle] = await this.database
      .select({ alias: salesCycles.alias, id: salesCycles.id })
      .from(salesCycles)
      .where(eq(salesCycles.id, cycleId))
      .limit(1);
    if (!cycle) throw new OperationsNotFoundError('No se encontró el período de venta');

    const lines = await this.loadKitchenLines({
      cycleId,
      operatingSiteId,
      ...(deliveryRunId ? { deliveryRunId } : { includeSentToStock: true }),
    });
    // El stock para la venta también se cocina: va aparte, para que se vea de dónde sale el número.
    // El stock de la ciudad del resumen; con todas, el de todas (STOCK_POR_CIUDAD_PLAN.md).
    const stock = deliveryRunId
      ? []
      : await this.listProductionStock(cycleId, operatingSiteId ?? null);
    /*
     * Lo vendido del stock (venta de oportunidad) no suma a lo que hay que cocinar: ya está en el
     * stock, o en el excedente de lo que se cocinó. Contarlo como pedido lo cocinaba dos veces.
     * Sigue teniendo su etiqueta con cliente: eso sale de las etiquetas, no de este resumen.
     */
    const cooking = lines.filter((line) => line.orderSource !== 'opportunity_sale');
    /*
     * Tags en la planilla de producción (2026-11-28): "al final del nombre" va pegado al cliente
     * (se ve en Intuitivos y excepciones); además, cada tag que sale tiene su lista de pedidos,
     * porque una vianda fija se suma con las demás y el tag no se vería.
     */
    /*
     * La vianda del stock vendida con el nombre de quien la compra (2026-11-30): en Cocina va con
     * los Especiales ("250 Santi · Keto · stock Noviembre 4"), porque se arma aparte. No se cocina.
     */
    const stockLines = await this.loadKitchenLines({
      cycleId,
      onlyNamedStock: true,
      operatingSiteId,
      ...(deliveryRunId ? { deliveryRunId } : {}),
    });
    const lineTags = await tagsByOrder(this.database, [
      ...new Set([...cooking, ...stockLines].map((line) => line.orderId)),
    ]);
    const withNameTags = (line: { customerDisplayName: string; orderId: string }) => {
      const extra = (lineTags.get(line.orderId) ?? [])
        .filter((tag) => tag.productionSheet === 'NAME')
        .map((tag) => tag.name);
      return extra.length > 0
        ? `${line.customerDisplayName} · ${extra.join(' · ')}`
        : line.customerDisplayName;
    };
    const namedStock = stockLines
      .map((line) => ({
        customerDisplayName: withNameTags(line),
        dietaryInstructions: [...line.dietaryInstructions],
        familyName: line.familyName,
        orderId: line.orderId,
        orderPublicNumber: line.orderPublicNumber,
        quantityUnits: line.quantityUnits,
        stockLabel: line.stockLabel ?? '',
        variantName: line.variantName,
      }))
      .sort((left, right) =>
        left.customerDisplayName.localeCompare(right.customerDisplayName, 'es-AR'),
      );
    const toCook = cooking.map((line) => {
      const extra = (lineTags.get(line.orderId) ?? [])
        .filter((tag) => tag.productionSheet === 'NAME')
        .map((tag) => tag.name);
      return extra.length > 0
        ? { ...line, customerDisplayName: `${line.customerDisplayName} · ${extra.join(' · ')}` }
        : line;
    });
    type TaggedOrder = { customerDisplayName: string; items: string[]; orderPublicNumber: string };
    const taggedByName = new Map<
      string,
      { checkColumn: boolean; name: string; orders: Map<string, TaggedOrder> }
    >();
    for (const line of cooking) {
      for (const tag of lineTags.get(line.orderId) ?? []) {
        if (tag.productionSheet === 'OFF') continue;
        const group = taggedByName.get(tag.id) ?? {
          checkColumn: tag.productionSheet === 'CHECK',
          name: tag.name,
          orders: new Map<string, TaggedOrder>(),
        };
        const order: TaggedOrder = group.orders.get(line.orderId) ?? {
          customerDisplayName: line.customerDisplayName,
          items: [],
          orderPublicNumber: line.orderPublicNumber,
        };
        order.items.push(`${line.familyName} ${line.variantName} × ${String(line.quantityUnits)}`);
        group.orders.set(line.orderId, order);
        taggedByName.set(tag.id, group);
      }
    }
    const tagged = [...taggedByName.values()].map((group) => ({
      checkColumn: group.checkColumn,
      name: group.name,
      orders: [...group.orders.values()]
        .map((order) => ({ ...order, items: order.items.join(', ') }))
        .sort((left, right) =>
          left.customerDisplayName.localeCompare(right.customerDisplayName, 'es-AR'),
        ),
    }));
    /*
     * El orden de las variedades tal como están cargadas en el menú del período (Keto, Anti-Age,
     * Vegetariano, Real…): la planilla de cocina va en ese orden y no alfabético.
     */
    const familyRows = await this.database
      .select({
        first: sql<string>`min(${weeklyMenuOfferings.createdAt})`,
        name: productFamilies.displayName,
      })
      .from(weeklyMenuOfferings)
      .innerJoin(weeklyMenus, eq(weeklyMenus.id, weeklyMenuOfferings.weeklyMenuId))
      .innerJoin(productVariants, eq(productVariants.id, weeklyMenuOfferings.productVariantId))
      .innerJoin(productFamilies, eq(productFamilies.id, productVariants.productFamilyId))
      .where(and(eq(weeklyMenus.salesCycleId, cycleId), eq(productFamilies.kind, 'FIXED')))
      .groupBy(productFamilies.displayName)
      .orderBy(sql`min(${weeklyMenuOfferings.createdAt})`);
    return {
      ...buildKitchenSummary(toCook),
      cycle,
      namedStock,
      tagged,
      familyOrder: familyRows.map((row) => row.name),
      frozenAt: null as Date | null,
      generatedAt: new Date(),
      stock: stock
        .map(({ familyName, quantityUnits, variantName }) => ({
          familyName,
          quantityUnits,
          variantName,
        }))
        .sort(compareProducts),
    };
  }

  // --- Kitchen labels: one entry per physical unit, one per order/cycle print run ----------------

  /**
   * Las etiquetas de cocina de un período: una por plato, sin cliente, con los platos
   * intercalados (ver `buildKitchenLabels`). Usa los mismos pedidos que las de vianda.
   */
  public async cycleKitchenLabels(
    cycleId: string,
    operatingSiteId?: string | null,
    zone?: string,
    deliveryRunId?: string,
    /** Etiquetas 2.0 pide siempre el tamaño: sin él, el 250 y el 400 se sumaban en un grupo. */
    options: { showSize?: boolean } = {},
  ) {
    const ajustes = await this.getLabelSettings();
    return buildKitchenLabels(
      await this.loadKitchenLines({
        cycleId,
        operatingSiteId,
        ...(zone ? { zone } : {}),
        ...(deliveryRunId ? { deliveryRunId } : {}),
      }),
      {
        intuitivoCustomerName: ajustes.intuitivoCustomerName,
        showSize: options.showSize ?? ajustes.showSize,
      },
    );
  }

  public async cycleLabels(
    cycleId: string,
    operatingSiteId?: string | null,
    zone?: string,
    deliveryRunId?: string,
  ) {
    const [cycle] = await this.database
      .select({ id: salesCycles.id })
      .from(salesCycles)
      .where(eq(salesCycles.id, cycleId))
      .limit(1);
    if (!cycle) throw new OperationsNotFoundError('No se encontró el período de venta');
    // Una por vianda o una por plato: lo decide el formato guardado, no quien llama. Así la
    // pantalla, la impresión de la tanda y la de un pedido suelto no pueden discrepar.
    const ajustes = await this.getLabelSettings();
    return buildLabels(
      await this.loadKitchenLines({
        cycleId,
        namedStock: true,
        operatingSiteId,
        ...(zone ? { zone } : {}),
        ...(deliveryRunId ? { deliveryRunId } : {}),
      }),
      { perDish: ajustes.onePerDish },
    );
  }

  public async orderLabels(orderId: string) {
    const order = await this.loadOrder(this.database, orderId);
    if (!order) throw new OperationsNotFoundError('No se encontró el pedido');
    const ajustes = await this.getLabelSettings();
    return buildLabels(await this.loadKitchenLines({ orderId }), {
      perDish: ajustes.onePerDish,
    });
  }

  /* La biblioteca de fondos. Cuál está en uso lo dice `label_settings`; esto es qué hay guardado. */
  public async listLabelBackgrounds() {
    return this.database.select().from(labelBackgrounds).orderBy(desc(labelBackgrounds.createdAt));
  }

  public async addLabelBackground(input: {
    createdByUserId?: string | undefined;
    displayName: string;
    imageUrl: string;
  }) {
    const [created] = await this.database
      .insert(labelBackgrounds)
      .values({
        createdByUserId: input.createdByUserId ?? null,
        displayName: input.displayName,
        imageUrl: input.imageUrl,
      })
      .returning();
    if (!created) throw new Error('Label background insert did not return a row');
    return created;
  }

  /**
   * Sacar un fondo de la biblioteca.
   *
   * Si era el que estaba en uso, las etiquetas quedan sin fondo: es lo honesto, porque la
   * alternativa —elegir otro por su cuenta— imprimiría una semana entera con un diseño que nadie
   * pidió.
   */
  public async deleteLabelBackground(id: string) {
    const [removed] = await this.database
      .delete(labelBackgrounds)
      .where(eq(labelBackgrounds.id, id))
      .returning({ imageUrl: labelBackgrounds.imageUrl });
    if (!removed) throw new OperationsNotFoundError('No se encontró el fondo de etiqueta');

    const [current] = await this.database
      .select({ backgroundImageUrl: labelSettings.backgroundImageUrl, id: labelSettings.id })
      .from(labelSettings)
      .orderBy(desc(labelSettings.updatedAt))
      .limit(1);
    if (current && current.backgroundImageUrl === removed.imageUrl) {
      await this.database
        .update(labelSettings)
        .set({ backgroundImageUrl: null, updatedAt: new Date() })
        .where(eq(labelSettings.id, current.id));
    }
  }

  public async getLabelSettings() {
    const [config] = await this.database
      .select()
      .from(labelSettings)
      .orderBy(desc(labelSettings.updatedAt))
      .limit(1);
    if (!config) return { ...LABEL_SETTINGS_FALLBACK, fields: [...LABEL_DEFAULT_FIELDS] };
    return {
      ...config,
      fields: parseLabelFields(config.fields),
      // Un layout que ya no existe cae en el de siempre en vez de romper la impresión.
      layout: (LABEL_LAYOUTS as readonly string[]).includes(config.layout)
        ? config.layout
        : 'clasica',
      namePosition: (NAME_POSITIONS as readonly string[]).includes(config.namePosition)
        ? config.namePosition
        : 'arriba',
    };
  }

  public async setLabelSettings(
    input: {
      alignment?: string | undefined;
      backgroundImageUrl?: string | null | undefined;
      customPhrase?: string | null | undefined;
      fields?: readonly string[] | undefined;
      fontFamily?: string | undefined;
      fontScale?: number | undefined;
      hideSurname?: boolean | undefined;
      labelGapMm?: number | undefined;
      layout?: string | undefined;
      logoHeightMm?: number | undefined;
      logoPaddingBottomMm?: number | undefined;
      showCutLines?: boolean | undefined;
      nameOnlyForComposable?: boolean | undefined;
      onePerDish?: boolean | undefined;
      showLogo?: boolean | undefined;
      kitchenMode?: boolean | undefined;
      showSize?: boolean | undefined;
      intuitivoCustomerName?: boolean | undefined;
      labelsPerPage: number;
      sheetHeightMm?: number | undefined;
      sheetMarginMm?: number | undefined;
      sheetWidthMm?: number | undefined;
      showBorders?: boolean | undefined;
      uppercaseName?: boolean | undefined;
      showCustomerName?: boolean | undefined;
      nameScale?: number | undefined;
      namePosition?: string | undefined;
      productionWeekday?: number | undefined;
      productionWeekOffset?: number | undefined;
    },
    context: OperationsContext,
  ) {
    return this.database
      .transaction(async (transaction) => {
        const [existing] = await transaction
          .select()
          .from(labelSettings)
          .orderBy(desc(labelSettings.updatedAt))
          .limit(1);
        // Cada campo que no viene conserva lo que había: la pantalla manda todo junto, pero el
        // endpoint también lo usa la subida de fondo, que sólo manda la imagen.
        const values = {
          alignment: input.alignment ?? existing?.alignment ?? 'center',
          backgroundImageUrl:
            input.backgroundImageUrl === undefined
              ? (existing?.backgroundImageUrl ?? null)
              : input.backgroundImageUrl,
          customPhrase:
            input.customPhrase === undefined
              ? (existing?.customPhrase ?? null)
              : input.customPhrase?.trim() || null,
          fields: (input.fields ?? parseLabelFields(existing?.fields)).join(','),
          fontFamily: input.fontFamily ?? existing?.fontFamily ?? 'system',
          fontScale: input.fontScale ?? existing?.fontScale ?? 100,
          hideSurname: input.hideSurname ?? existing?.hideSurname ?? false,
          labelGapMm: input.labelGapMm ?? existing?.labelGapMm ?? 4,
          layout: (LABEL_LAYOUTS as readonly string[]).includes(input.layout ?? '')
            ? (input.layout as string)
            : (existing?.layout ?? 'clasica'),
          logoHeightMm: input.logoHeightMm ?? existing?.logoHeightMm ?? 10,
          logoPaddingBottomMm: input.logoPaddingBottomMm ?? existing?.logoPaddingBottomMm ?? 2,
          showCutLines: input.showCutLines ?? existing?.showCutLines ?? true,
          nameOnlyForComposable:
            input.nameOnlyForComposable ?? existing?.nameOnlyForComposable ?? false,
          onePerDish: input.onePerDish ?? existing?.onePerDish ?? false,
          showLogo: input.showLogo ?? existing?.showLogo ?? true,
          kitchenMode: input.kitchenMode ?? existing?.kitchenMode ?? false,
          showSize: input.showSize ?? existing?.showSize ?? false,
          intuitivoCustomerName:
            input.intuitivoCustomerName ?? existing?.intuitivoCustomerName ?? true,
          labelsPerPage: input.labelsPerPage,
          sheetHeightMm: input.sheetHeightMm ?? existing?.sheetHeightMm ?? 297,
          sheetMarginMm: input.sheetMarginMm ?? existing?.sheetMarginMm ?? 12,
          sheetWidthMm: input.sheetWidthMm ?? existing?.sheetWidthMm ?? 210,
          showBorders: input.showBorders ?? existing?.showBorders ?? true,
          updatedByUserId: context.actorUserId ?? null,
          uppercaseName: input.uppercaseName ?? existing?.uppercaseName ?? false,
          showCustomerName: input.showCustomerName ?? existing?.showCustomerName ?? true,
          nameScale: input.nameScale ?? existing?.nameScale ?? 100,
          namePosition: (NAME_POSITIONS as readonly string[]).includes(input.namePosition ?? '')
            ? (input.namePosition as string)
            : (existing?.namePosition ?? 'arriba'),
          productionWeekday: input.productionWeekday ?? existing?.productionWeekday ?? 4,
          productionWeekOffset: input.productionWeekOffset ?? existing?.productionWeekOffset ?? 0,
        };
        let row: typeof labelSettings.$inferSelect | undefined;
        if (existing) {
          [row] = await transaction
            .update(labelSettings)
            .set({ ...values, updatedAt: new Date() })
            .where(eq(labelSettings.id, existing.id))
            .returning();
        } else {
          [row] = await transaction.insert(labelSettings).values(values).returning();
        }
        if (!row) throw new Error('Label settings upsert did not return a row');

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'label_settings.updated',
          actor: auditActor(context),
          after: { backgroundImageUrl: row.backgroundImageUrl, labelsPerPage: row.labelsPerPage },
          ...(existing
            ? {
                before: {
                  backgroundImageUrl: existing.backgroundImageUrl,
                  labelsPerPage: existing.labelsPerPage,
                },
              }
            : {}),
          correlationId: context.correlationId,
          entityId: row.id,
          entityType: 'label_settings',
          requestId: context.requestId,
          source: context.source,
        });
        /*
         * La misma forma que devuelve la lectura.
         *
         * `fields` se guarda como texto separado por comas y el contrato espera un array. Devolver
         * la fila cruda hacía fallar el parseo de la respuesta *después* de haber guardado: el
         * cambio quedaba aplicado y la pantalla mostraba "Ocurrió un error inesperado", así que
         * parecía no haber guardado nada.
         */
        return {
          ...row,
          fields: parseLabelFields(row.fields),
          layout: (LABEL_LAYOUTS as readonly string[]).includes(row.layout)
            ? row.layout
            : 'clasica',
          namePosition: (NAME_POSITIONS as readonly string[]).includes(row.namePosition)
            ? row.namePosition
            : 'arriba',
        };
      })
      .catch(translateDatabaseConflict);
  }

  // --- Production: "informar producción real" and snapshots -------------------------------------

  private async listProductionActualsRows(
    database: Database | DatabaseTransaction,
    cycleId: string,
  ) {
    return database
      .select({
        familyName: productionActuals.familyName,
        quantityUnits: productionActuals.quantityUnits,
        reportedAt: productionActuals.reportedAt,
        reportedByUserId: productionActuals.reportedByUserId,
        variantName: productionActuals.variantName,
      })
      .from(productionActuals)
      .where(eq(productionActuals.salesCycleId, cycleId))
      .orderBy(asc(productionActuals.familyName), asc(productionActuals.variantName));
  }

  public async listProductionActuals(cycleId: string) {
    return this.listProductionActualsRows(this.database, cycleId);
  }

  // Kitchen reports one (family, variant) count at a time or in a batch; either way the current
  // count is what matters, not a history of corrections, so each entry upserts rather than appends.
  public async reportProduction(
    cycleId: string,
    entries: readonly { familyName: string; quantityUnits: number; variantName: string }[],
    context: OperationsContext,
  ) {
    if (entries.length === 0)
      throw new OperationsConflictError('Informá al menos una cantidad producida.');
    return this.database
      .transaction(async (transaction) => {
        const [cycle] = await transaction
          .select({ id: salesCycles.id })
          .from(salesCycles)
          .where(eq(salesCycles.id, cycleId))
          .limit(1);
        if (!cycle) throw new OperationsNotFoundError('No se encontró el período de venta');

        const reportedAt = new Date();
        for (const entry of entries) {
          await transaction
            .insert(productionActuals)
            .values({
              familyName: entry.familyName,
              quantityUnits: entry.quantityUnits,
              reportedAt,
              reportedByUserId: context.actorUserId ?? null,
              salesCycleId: cycleId,
              variantName: entry.variantName,
            })
            .onConflictDoUpdate({
              set: {
                quantityUnits: entry.quantityUnits,
                reportedAt,
                reportedByUserId: context.actorUserId ?? null,
                updatedAt: reportedAt,
              },
              target: [
                productionActuals.salesCycleId,
                productionActuals.familyName,
                productionActuals.variantName,
              ],
            });
        }

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'production.reported',
          actor: auditActor(context),
          after: { entries: [...entries] },
          correlationId: context.correlationId,
          entityId: cycleId,
          entityType: 'sales_cycle',
          requestId: context.requestId,
          source: context.source,
        });

        return this.listProductionActualsRows(transaction, cycleId);
      })
      .catch(translateDatabaseConflict);
  }

  public async listProductionSnapshots(cycleId: string) {
    return this.database
      .select()
      .from(productionSnapshots)
      .where(eq(productionSnapshots.salesCycleId, cycleId))
      .orderBy(asc(productionSnapshots.kind));
  }

  // Regenerating a snapshot overwrites the row for that (cycle, kind): the payload is a cache of a
  // computed view (kitchen summary + actuals so far), never a second source of truth for the orders
  // and actuals it summarizes, which stay independently queryable regardless of whether a snapshot
  // was ever taken.
  public async generateProductionSnapshot(
    cycleId: string,
    kind: 'final' | 'partial',
    operatingSiteId: string | null | undefined,
    context: OperationsContext,
  ) {
    const summary = await this.kitchenSummary(cycleId, operatingSiteId);
    const actuals = await this.listProductionActuals(cycleId);

    let delta: ReturnType<typeof computeProductionDelta> | null = null;
    if (kind === 'final') {
      const [partial] = await this.database
        .select({ payload: productionSnapshots.payload })
        .from(productionSnapshots)
        .where(
          and(
            eq(productionSnapshots.salesCycleId, cycleId),
            eq(productionSnapshots.kind, 'partial'),
          ),
        )
        .limit(1);
      if (partial) {
        const previousBase = (
          partial.payload as {
            base?: { familyName: string; quantityUnits: number; variantName: string }[];
          }
        ).base;
        if (previousBase) delta = computeProductionDelta(previousBase, summary.base);
      }
    }

    const payload = {
      actuals,
      base: summary.base,
      custom: summary.custom,
      cycle: summary.cycle,
      delta,
      // El snapshot guarda lo mismo que muestra la pantalla: si el consolidado en vivo dice
      // cuántas porciones de cada plato hacen falta, el congelado también tiene que decirlo.
      dishTally: summary.dishTally,
      totalOrders: summary.totalOrders,
      totalUnits: summary.totalUnits,
    };

    return this.database
      .transaction(async (transaction) => {
        const [row] = await transaction
          .insert(productionSnapshots)
          .values({
            generatedByUserId: context.actorUserId ?? null,
            kind,
            payload,
            salesCycleId: cycleId,
          })
          .onConflictDoUpdate({
            set: {
              generatedAt: new Date(),
              generatedByUserId: context.actorUserId ?? null,
              payload,
            },
            target: [productionSnapshots.salesCycleId, productionSnapshots.kind],
          })
          .returning();
        if (!row) throw new Error('Snapshot upsert did not return a row');

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'production.snapshot_generated',
          actor: auditActor(context),
          after: { kind, totalUnits: summary.totalUnits },
          correlationId: context.correlationId,
          entityId: row.id,
          entityType: 'production_snapshot',
          requestId: context.requestId,
          source: context.source,
        });
        return row;
      })
      .catch(translateDatabaseConflict);
  }

  // --- Excedente: coefficient, tracking, write-offs, and opportunity-sale stock ------------------

  private async surplusCoefficientPercent(database: Database | DatabaseTransaction) {
    const [config] = await database
      .select({ coefficientPercent: surplusConfigs.coefficientPercent })
      .from(surplusConfigs)
      .orderBy(desc(surplusConfigs.updatedAt))
      .limit(1);
    return config ? Number(config.coefficientPercent) : 0;
  }

  public async getSurplusConfig() {
    const [config] = await this.database
      .select()
      .from(surplusConfigs)
      .orderBy(desc(surplusConfigs.updatedAt))
      .limit(1);
    return config ?? { coefficientPercent: '0', id: null, updatedAt: null, updatedByUserId: null };
  }

  public async setSurplusConfig(coefficientPercent: number, context: OperationsContext) {
    return this.database
      .transaction(async (transaction) => {
        const [existing] = await transaction
          .select()
          .from(surplusConfigs)
          .orderBy(desc(surplusConfigs.updatedAt))
          .limit(1);
        const value = coefficientPercent.toFixed(2);
        let row: typeof surplusConfigs.$inferSelect | undefined;
        if (existing) {
          [row] = await transaction
            .update(surplusConfigs)
            .set({
              coefficientPercent: value,
              updatedAt: new Date(),
              updatedByUserId: context.actorUserId ?? null,
            })
            .where(eq(surplusConfigs.id, existing.id))
            .returning();
        } else {
          [row] = await transaction
            .insert(surplusConfigs)
            .values({ coefficientPercent: value, updatedByUserId: context.actorUserId ?? null })
            .returning();
        }
        if (!row) throw new Error('Surplus config upsert did not return a row');

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'surplus.config_updated',
          actor: auditActor(context),
          after: { coefficientPercent: row.coefficientPercent },
          ...(existing ? { before: { coefficientPercent: existing.coefficientPercent } } : {}),
          correlationId: context.correlationId,
          entityId: row.id,
          entityType: 'surplus_config',
          requestId: context.requestId,
          source: context.source,
        });
        return row;
      })
      .catch(translateDatabaseConflict);
  }

  /** One row per active operating site with its latest settings (defaults when no row exists yet
   * for that site). For the settings screen, not the distribution path — that path calls
   * `isIntuitivoEnabledForSite` directly instead of listing everything. */
  public async listMenuCatalogSettings() {
    const sites = await this.database
      .select({ displayName: operatingSites.displayName, id: operatingSites.id })
      .from(operatingSites)
      .where(eq(operatingSites.active, true))
      .orderBy(asc(operatingSites.displayName));

    const rows = await this.database
      .select({
        dietaryInstructionsEnabled: menuCatalogSettings.dietaryInstructionsEnabled,
        intuitivoEnabled: menuCatalogSettings.intuitivoEnabled,
        intuitivoExtraDishMinor: menuCatalogSettings.intuitivoExtraDishMinor,
        intuitivoMaxDishes: menuCatalogSettings.intuitivoMaxDishes,
        intuitivoPricingFactorBp: menuCatalogSettings.intuitivoPricingFactorBp,
        intuitivoPricingMode: menuCatalogSettings.intuitivoPricingMode,
        intuitivoRoundingMinor: menuCatalogSettings.intuitivoRoundingMinor,
        operatingSiteId: menuCatalogSettings.operatingSiteId,
        updatedAt: menuCatalogSettings.updatedAt,
      })
      .from(menuCatalogSettings)
      .orderBy(desc(menuCatalogSettings.updatedAt));
    const latestBySite = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      if (row.operatingSiteId && !latestBySite.has(row.operatingSiteId))
        latestBySite.set(row.operatingSiteId, row);
    }

    return sites.map((site) => ({
      // Sin fila todavía: el Intuitivo viene encendido —es parte de la oferta— y las indicaciones
      // alimentarias apagadas, porque se pidió sacarlas.
      dietaryInstructionsEnabled: latestBySite.get(site.id)?.dietaryInstructionsEnabled ?? false,
      intuitivoEnabled: latestBySite.get(site.id)?.intuitivoEnabled ?? true,
      // Los mismos valores que la tabla, para que una ciudad sin fila se vea como una
      // configurada de fábrica y no como una sin regla.
      intuitivoExtraDishMinor: latestBySite.get(site.id)?.intuitivoExtraDishMinor ?? 0,
      intuitivoMaxDishes: latestBySite.get(site.id)?.intuitivoMaxDishes ?? 15,
      intuitivoPricingFactorBp: latestBySite.get(site.id)?.intuitivoPricingFactorBp ?? 10_000,
      intuitivoPricingMode: (latestBySite.get(site.id)?.intuitivoPricingMode ??
        'proporcional') as IntuitivoPricingMode,
      intuitivoRoundingMinor: latestBySite.get(site.id)?.intuitivoRoundingMinor ?? 50_000,
      operatingSiteId: site.id,
      operatingSiteName: site.displayName,
    }));
  }

  /**
   * Cuántos platos admite un Intuitivo acá y cómo se propone su precio de más.
   *
   * Sin fila de ajustes valen los mismos valores que la tabla: hasta quince platos, proporcional
   * y al quinientos. Repetirlos acá es a propósito — una ciudad sin configurar tiene que
   * comportarse igual que una configurada con los valores de fábrica, y no quedarse sin regla.
   */
  private async intuitivoRuleForSite(
    database: Database | DatabaseTransaction,
    operatingSiteId: string | null,
  ): Promise<{ maxDishes: number; rule: IntuitivoPricingRule }> {
    const porDefecto = {
      maxDishes: 15,
      rule: {
        extraDishMinor: 0,
        factorBasisPoints: 10_000,
        mode: 'proporcional' as const,
        roundingMinor: 50_000,
      },
    };
    if (!operatingSiteId) return porDefecto;

    const [row] = await database
      .select({
        extraDishMinor: menuCatalogSettings.intuitivoExtraDishMinor,
        factorBasisPoints: menuCatalogSettings.intuitivoPricingFactorBp,
        maxDishes: menuCatalogSettings.intuitivoMaxDishes,
        mode: menuCatalogSettings.intuitivoPricingMode,
        roundingMinor: menuCatalogSettings.intuitivoRoundingMinor,
      })
      .from(menuCatalogSettings)
      .where(eq(menuCatalogSettings.operatingSiteId, operatingSiteId))
      .orderBy(desc(menuCatalogSettings.updatedAt))
      .limit(1);
    if (!row) return porDefecto;

    return {
      maxDishes: row.maxDishes,
      rule: {
        extraDishMinor: row.extraDishMinor,
        factorBasisPoints: row.factorBasisPoints,
        // El check de la tabla ya limita los valores; esto es sólo el estrechamiento de tipo.
        mode: row.mode as IntuitivoPricingMode,
        roundingMinor: row.roundingMinor,
      },
    };
  }

  private async isIntuitivoEnabledForSite(
    database: Database | DatabaseTransaction,
    operatingSiteId: string,
  ): Promise<boolean> {
    const [row] = await database
      .select({ intuitivoEnabled: menuCatalogSettings.intuitivoEnabled })
      .from(menuCatalogSettings)
      .where(eq(menuCatalogSettings.operatingSiteId, operatingSiteId))
      .orderBy(desc(menuCatalogSettings.updatedAt))
      .limit(1);
    return row?.intuitivoEnabled ?? true;
  }

  /**
   * Guardar los ajustes de catálogo de una ciudad.
   *
   * Recibe sólo lo que cambió: la pantalla toca un tilde por vez, y mandar los dos obligaría a que
   * conozca el valor del otro para no pisarlo.
   */
  public async setMenuCatalogSettings(
    operatingSiteId: string,
    changes: {
      dietaryInstructionsEnabled?: boolean | undefined;
      intuitivoEnabled?: boolean | undefined;
      intuitivoExtraDishMinor?: number | undefined;
      intuitivoMaxDishes?: number | undefined;
      intuitivoPricingFactorBp?: number | undefined;
      intuitivoPricingMode?: string | undefined;
      intuitivoRoundingMinor?: number | undefined;
    },
    context: OperationsContext,
  ) {
    return this.database.transaction(async (transaction) => {
      const [site] = await transaction
        .select({ id: operatingSites.id })
        .from(operatingSites)
        .where(eq(operatingSites.id, operatingSiteId))
        .limit(1);
      if (!site) throw new OperationsNotFoundError('No se encontró la sede');

      const [existing] = await transaction
        .select()
        .from(menuCatalogSettings)
        .where(eq(menuCatalogSettings.operatingSiteId, operatingSiteId))
        .orderBy(desc(menuCatalogSettings.updatedAt))
        .limit(1);

      let row: typeof menuCatalogSettings.$inferSelect | undefined;
      if (existing) {
        [row] = await transaction
          .update(menuCatalogSettings)
          .set({
            ...changes,
            updatedAt: new Date(),
            updatedByUserId: context.actorUserId ?? null,
          })
          .where(eq(menuCatalogSettings.id, existing.id))
          .returning();
      } else {
        [row] = await transaction
          .insert(menuCatalogSettings)
          .values({
            ...changes,
            operatingSiteId,
            updatedByUserId: context.actorUserId ?? null,
          })
          .returning();
      }
      if (!row) throw new Error('Menu catalog settings upsert did not return a row');

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'menu_catalog.settings_updated',
        actor: auditActor(context),
        after: {
          dietaryInstructionsEnabled: row.dietaryInstructionsEnabled,
          intuitivoEnabled: row.intuitivoEnabled,
        },
        ...(existing
          ? {
              before: {
                dietaryInstructionsEnabled: existing.dietaryInstructionsEnabled,
                intuitivoEnabled: existing.intuitivoEnabled,
              },
            }
          : {}),
        correlationId: context.correlationId,
        entityId: row.id,
        entityType: 'menu_catalog_settings',
        metadata: { operatingSiteId },
        requestId: context.requestId,
        source: context.source,
      });
      return row;
    });
  }

  // Demanda confirmada excludes opportunity sales (they consume excedente, they do not create
  // demand). Producción planificada is a display-only suggestion (demand × (1 + coefficient)); what
  // kitchen actually makes is `producción real`, reported separately. Excedente efectivo is what's
  // left after confirmed demand is covered; disponible subtracts what has already been sold as an
  // opportunity sale or written off, so it never double-counts.
  private async surplusRows(
    database: Database | DatabaseTransaction,
    cycleId: string,
    /*
     * Una ciudad (STOCK_POR_CIUDAD_PLAN.md, 2026-10-29): sus pedidos, su stock y sus bajas. Null:
     * todas juntas, como antes.
     */
    operatingSiteId: string | null = null,
  ): Promise<Map<string, SurplusRow>> {
    const coefficientPercent = await this.surplusCoefficientPercent(database);

    const lines = await database
      .select({
        familyName: orderItems.productNameSnapshot,
        quantityUnits: orderItems.quantityUnits,
        source: orders.source,
        variantName: orderItems.variantSnapshot,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(
        and(
          eq(orders.salesCycleId, cycleId),
          or(
            inArray(orders.status, ['CONFIRMED', 'READY', 'DELIVERED']),
            // Cancelado después de cocinarse: sus viandas están en un lote, no sobran acá.
            and(eq(orders.status, 'CANCELLED'), eq(orders.cancelledToStock, true)),
          ),
          // Lo vendido de un lote de un período anterior descuenta del lote, no de este período.
          isNull(orderItems.stockLotId),
          operatingSiteId ? eq(orders.operatingSiteId, operatingSiteId) : undefined,
        ),
      );
    /*
     * La producción real es una sola, la de la cocina: no dice cuánto es de cada ciudad. Lo
     * disponible de una ciudad sale de su stock, y abajo se topa con lo disponible del total.
     */
    const actuals = operatingSiteId ? [] : await this.listProductionActualsRows(database, cycleId);
    const writeoffs = await database
      .select({
        familyName: surplusWriteoffs.familyName,
        operatingSiteId: surplusWriteoffs.operatingSiteId,
        quantityUnits: surplusWriteoffs.quantityUnits,
        variantName: surplusWriteoffs.variantName,
      })
      .from(surplusWriteoffs)
      .where(eq(surplusWriteoffs.salesCycleId, cycleId));
    const stock = await database
      .select({
        familyName: productionStock.familyName,
        operatingSiteId: productionStock.operatingSiteId,
        origin: productionStock.origin,
        quantityUnits: productionStock.quantityUnits,
        variantName: productionStock.variantName,
      })
      .from(productionStock)
      .where(eq(productionStock.salesCycleId, cycleId));
    const ofSite = await this.siteFilter(database, cycleId, operatingSiteId, [
      ...writeoffs,
      ...stock,
    ]);

    const rows = new Map<string, SurplusRow>();
    const ensure = (familyName: string, variantName: string) => {
      const key = surplusKey(familyName, variantName);
      let row = rows.get(key);
      if (!row) {
        row = {
          bajaMerma: 0,
          demandaConfirmada: 0,
          disponible: 0,
          excedenteEfectivo: 0,
          familyName,
          produccionPlanificada: 0,
          produccionReal: null,
          sobrante: 0,
          stockPlanificado: 0,
          variantName,
          vendidoOportunidad: 0,
        };
        rows.set(key, row);
      }
      return row;
    };

    for (const line of lines) {
      const row = ensure(line.familyName, line.variantName);
      if (line.source === 'opportunity_sale') row.vendidoOportunidad += line.quantityUnits;
      else row.demandaConfirmada += line.quantityUnits;
    }
    for (const actual of actuals) {
      const row = ensure(actual.familyName, actual.variantName);
      row.produccionReal = (row.produccionReal ?? 0) + actual.quantityUnits;
    }
    for (const writeoff of writeoffs.filter(ofSite)) {
      const row = ensure(writeoff.familyName, writeoff.variantName);
      row.bajaMerma += writeoff.quantityUnits;
    }
    for (const item of stock.filter(ofSite)) {
      const row = ensure(item.familyName, item.variantName);
      if (item.origin === 'carry_over') row.sobrante += item.quantityUnits;
      else row.stockPlanificado += item.quantityUnits;
    }

    for (const row of rows.values()) {
      // Lo que hay que cocinar: lo pedido con su coeficiente, más el stock para la venta.
      row.produccionPlanificada =
        Math.ceil(row.demandaConfirmada * (1 + coefficientPercent / 100)) + row.stockPlanificado;
      /*
       * Lo que se puede vender del stock. Con la producción real informada, lo que sobró de verdad;
       * antes de informarla, el stock planificado: así se puede vender el stock mientras se cocina.
       */
      row.excedenteEfectivo =
        (row.produccionReal === null
          ? row.stockPlanificado
          : Math.max(0, row.produccionReal - row.demandaConfirmada)) +
        // El sobrante de un período anterior ya está cocinado: se puede vender desde el primer día.
        row.sobrante;
      row.disponible = Math.max(0, row.excedenteEfectivo - row.vendidoOportunidad - row.bajaMerma);
    }
    // Una ciudad nunca vende más de lo que queda en total (si la cocina hizo menos de lo pedido).
    if (operatingSiteId) {
      const all = await this.surplusRows(database, cycleId);
      /*
       * Lo que la cocina hizo de más sin que fuera stock de ninguna ciudad (la producción real pasó
       * lo pedido más el stock): va a la ciudad que más vendió esa variedad, la misma regla del
       * cierre. Con una sola ciudad queda todo como antes.
       */
      const ownTotal = new Map<string, number>();
      for (const item of stock) {
        const key = surplusKey(item.familyName, item.variantName);
        ownTotal.set(key, (ownTotal.get(key) ?? 0) + item.quantityUnits);
      }
      let siteOf: ((familyName: string, variantName: string) => { id: string } | null) | null =
        null;
      for (const [key, total] of all) {
        const pool = Math.max(0, total.excedenteEfectivo - (ownTotal.get(key) ?? 0));
        if (pool === 0 || total.produccionReal === null) continue;
        siteOf ??= await this.leftoverSite(database, cycleId);
        if (siteOf(total.familyName, total.variantName)?.id !== operatingSiteId) continue;
        const row = ensure(total.familyName, total.variantName);
        row.excedenteEfectivo += pool;
        row.disponible = Math.max(
          0,
          row.excedenteEfectivo - row.vendidoOportunidad - row.bajaMerma,
        );
      }
      for (const [key, row] of rows)
        row.disponible = Math.min(row.disponible, all.get(key)?.disponible ?? 0);
    }
    return rows;
  }

  /**
   * Qué filas de stock o de bajas son de una ciudad (STOCK_POR_CIUDAD_PLAN.md). Las que quedaron
   * sin ciudad —las escribió el código anterior entre la migración 0077 y este deploy— toman la de
   * la regla del cierre. Sin ciudad pedida, todas.
   */
  private async siteFilter(
    executor: Pick<Database, 'select'>,
    cycleId: string,
    operatingSiteId: string | null,
    rows: readonly SiteScopedRow[],
  ): Promise<(row: SiteScopedRow) => boolean> {
    if (!operatingSiteId) return () => true;
    const siteOf = rows.some((row) => !row.operatingSiteId)
      ? await this.leftoverSite(executor, cycleId)
      : null;
    return (row) =>
      (row.operatingSiteId ?? siteOf?.(row.familyName, row.variantName)?.id ?? null) ===
      operatingSiteId;
  }

  /**
   * El stock para la venta del período, por variedad y tamaño: el de una ciudad o, sin ciudad, la
   * suma de todas (STOCK_POR_CIUDAD_PLAN.md).
   */
  public async listProductionStock(cycleId: string, operatingSiteId: string | null = null) {
    const rows = await this.database
      .select({
        familyName: productionStock.familyName,
        notes: productionStock.notes,
        operatingSiteId: productionStock.operatingSiteId,
        quantityUnits: productionStock.quantityUnits,
        updatedAt: productionStock.updatedAt,
        variantName: productionStock.variantName,
      })
      .from(productionStock)
      .where(and(eq(productionStock.salesCycleId, cycleId), eq(productionStock.origin, 'planned')))
      .orderBy(asc(productionStock.familyName), asc(productionStock.variantName));
    const ofSite = await this.siteFilter(this.database, cycleId, operatingSiteId, rows);
    const merged = new Map<
      string,
      {
        familyName: string;
        notes: string | null;
        quantityUnits: number;
        updatedAt: Date;
        variantName: string;
      }
    >();
    for (const row of rows.filter(ofSite)) {
      const key = surplusKey(row.familyName, row.variantName);
      const current = merged.get(key);
      merged.set(
        key,
        current
          ? {
              ...current,
              notes: current.notes ?? row.notes,
              quantityUnits: current.quantityUnits + row.quantityUnits,
              updatedAt: row.updatedAt > current.updatedAt ? row.updatedAt : current.updatedAt,
            }
          : {
              familyName: row.familyName,
              notes: row.notes,
              quantityUnits: row.quantityUnits,
              updatedAt: row.updatedAt,
              variantName: row.variantName,
            },
      );
    }
    return [...merged.values()];
  }

  /** Las etiquetas ya impresas del período (Etiquetas 2.0): para avisar antes de repetirlas. */
  public async listPrintedLabels(cycleId: string) {
    return this.database
      .select({
        key: labelPrints.labelKey,
        kind: labelPrints.kind,
        lastPrintedAt: labelPrints.lastPrintedAt,
        printCount: labelPrints.printCount,
      })
      .from(labelPrints)
      .where(eq(labelPrints.salesCycleId, cycleId));
  }

  /** Anotar una tanda impresa: la que ya estaba suma una impresión más. */
  public async recordPrintedLabels(
    cycleId: string,
    labels: readonly { key: string; kind: 'menu' | 'plato' }[],
    context: OperationsContext,
  ) {
    const unique = [...new Map(labels.map((label) => [label.key, label])).values()];
    for (let start = 0; start < unique.length; start += 200) {
      await this.database
        .insert(labelPrints)
        .values(
          unique.slice(start, start + 200).map((label) => ({
            actorUserId: context.actorUserId ?? null,
            kind: label.kind,
            labelKey: label.key,
            salesCycleId: cycleId,
          })),
        )
        .onConflictDoUpdate({
          set: {
            actorUserId: context.actorUserId ?? null,
            lastPrintedAt: new Date(),
            printCount: sql`${labelPrints.printCount} + 1`,
          },
          target: [labelPrints.salesCycleId, labelPrints.labelKey],
        });
    }
    return { recorded: unique.length };
  }

  /**
   * Un lote con lo que le queda: lo cargado menos lo dado de baja menos lo vendido (ítems de pedidos
   * no cancelados). `excludeOrderId`: al editar un pedido, sus propias viandas no cuentan.
   */
  private async lotAvailability(
    executor: Pick<Database, 'select'>,
    lotId: string,
    excludeOrderId?: string,
  ) {
    const [lot] = await executor
      .select({
        cycleAlias: salesCycles.alias,
        expiresAt: stockLots.expiresAt,
        familyName: stockLots.familyName,
        id: stockLots.id,
        operatingSiteId: stockLots.operatingSiteId,
        quantityUnits: stockLots.quantityUnits,
        variantName: stockLots.variantName,
        dishSelections: stockLots.dishSelections,
        writtenOffUnits: stockLots.writtenOffUnits,
      })
      .from(stockLots)
      .innerJoin(salesCycles, eq(salesCycles.id, stockLots.salesCycleId))
      .where(eq(stockLots.id, lotId))
      .limit(1);
    if (!lot) return null;
    const [sold] = await executor
      .select({ total: sql<number>`coalesce(sum(${orderItems.quantityUnits}), 0)::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(
        and(
          eq(orderItems.stockLotId, lotId),
          ne(orders.status, 'CANCELLED'),
          excludeOrderId ? ne(orders.id, excludeOrderId) : undefined,
        ),
      );
    const soldUnits = sold?.total ?? 0;
    return {
      ...lot,
      available: Math.max(0, lot.quantityUnits - lot.writtenOffUnits - soldUnits),
      soldUnits,
    };
  }

  /** Un lote que se puede vender en esa ciudad: existe, es de ahí y no venció. */
  private async sellableLot(
    executor: Pick<Database, 'select'>,
    lotId: string,
    excludeOrderId: string | undefined,
    operatingSiteId: string | null,
  ) {
    const lot = await this.lotAvailability(executor, lotId, excludeOrderId);
    if (!lot) throw new OperationsNotFoundError('No se encontró ese stock.');
    if (operatingSiteId && lot.operatingSiteId !== operatingSiteId)
      throw new OperationsConflictError('Ese stock es de otra ciudad.');
    if (lot.expiresAt.getTime() < Date.now())
      throw new OperationsConflictError(
        `El stock de ${lot.cycleAlias} venció: pasó más de un mes.`,
      );
    return lot;
  }

  /**
   * Un pedido cancelado después de cocinarse pasa sus viandas al stock (2026-10-25).
   *
   * Lo fijo se suma al lote de su variedad y tamaño de ese período y esa ciudad (o abre uno); un
   * Intuitivo abre un lote propio con sus platos. Lo que el pedido ya sacaba de un lote vuelve solo
   * a ese lote al cancelarse, así que no se toca.
   */
  private async cancelledOrderToStock(
    transaction: DatabaseTransaction,
    order: { closeAt: Date; id: string; operatingSiteId: string | null; salesCycleId: string },
    context: OperationsContext,
  ) {
    const composableFamilyName = await this.composableFamilyName(transaction);
    const items = await transaction
      .select({
        familyName: orderItems.productNameSnapshot,
        id: orderItems.id,
        offeringId: orderItems.offeringId,
        quantityUnits: orderItems.quantityUnits,
        stockLotId: orderItems.stockLotId,
        variantName: orderItems.variantSnapshot,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));
    const siteOf = order.operatingSiteId
      ? null
      : await this.leftoverSite(transaction, order.salesCycleId);
    const expiresAt = new Date(order.closeAt.getTime() + LOT_LIFETIME_MS);
    for (const item of items) {
      if (item.stockLotId) continue;
      const siteId = order.operatingSiteId ?? siteOf?.(item.familyName, item.variantName)?.id;
      if (!siteId) continue;
      const selections = await transaction
        .select({
          dishName: orderItemSelections.dishNameSnapshot,
          familyName: orderItemSelections.sourceFamilySnapshot,
          slot: orderItemSelections.sourceSlot,
        })
        .from(orderItemSelections)
        .where(eq(orderItemSelections.orderItemId, item.id))
        .orderBy(asc(orderItemSelections.slot));
      if (selections.length > 0 || sameFamily(item.familyName, composableFamilyName)) {
        // Un Intuitivo igual a la base no guarda platos: son los del menú.
        const dishes =
          selections.length > 0 || !item.offeringId
            ? selections
            : (
                await transaction
                  .select({ dishName: weeklyMenuItems.dishName, slot: weeklyMenuItems.slot })
                  .from(weeklyMenuItems)
                  .where(eq(weeklyMenuItems.offeringId, item.offeringId))
                  .orderBy(asc(weeklyMenuItems.slot))
              ).map((dish) => ({ ...dish, familyName: null }));
        await transaction.insert(stockLots).values({
          actorUserId: context.actorUserId ?? null,
          dishSelections: dishes,
          expiresAt,
          familyName: item.familyName,
          operatingSiteId: siteId,
          quantityUnits: 1,
          salesCycleId: order.salesCycleId,
          sourceOrderId: order.id,
          variantName: item.variantName,
        });
        continue;
      }
      await this.addToVarietyLot(
        transaction,
        {
          familyName: item.familyName,
          operatingSiteId: siteId,
          salesCycleId: order.salesCycleId,
          variantName: item.variantName,
        },
        item.quantityUnits,
        { actorUserId: context.actorUserId ?? null, expiresAt },
      );
    }
  }

  /** Suma viandas al lote de esa variedad, período y ciudad; si no hay, lo abre. */
  private async addToVarietyLot(
    transaction: DatabaseTransaction,
    key: { familyName: string; operatingSiteId: string; salesCycleId: string; variantName: string },
    units: number,
    created: { actorUserId: string | null; expiresAt: Date },
  ) {
    const [existing] = await transaction
      .select({ id: stockLots.id })
      .from(stockLots)
      .where(
        and(
          eq(stockLots.salesCycleId, key.salesCycleId),
          eq(stockLots.operatingSiteId, key.operatingSiteId),
          eq(stockLots.familyName, key.familyName),
          eq(stockLots.variantName, key.variantName),
          isNull(stockLots.dishSelections),
        ),
      )
      .limit(1);
    if (existing) {
      await transaction
        .update(stockLots)
        .set({ quantityUnits: sql`${stockLots.quantityUnits} + ${units}`, updatedAt: new Date() })
        .where(eq(stockLots.id, existing.id));
      return;
    }
    await transaction.insert(stockLots).values({ ...key, ...created, quantityUnits: units });
  }

  /**
   * Reactivar un pedido que había pasado a stock: sus viandas salen del lote. Si ya se vendieron,
   * no se puede: no hay de dónde sacarlas.
   */
  private async reactivatedOrderFromStock(
    transaction: DatabaseTransaction,
    order: { id: string; operatingSiteId: string | null; salesCycleId: string },
  ) {
    const ownLots = await transaction
      .select({ id: stockLots.id })
      .from(stockLots)
      .where(eq(stockLots.sourceOrderId, order.id));
    for (const own of ownLots) {
      const lot = await this.lotAvailability(transaction, own.id);
      if (lot && lot.soldUnits > 0)
        throw new OperationsConflictError(
          'El Intuitivo de este pedido ya se vendió del stock: no se puede reactivar.',
        );
      await transaction.delete(stockLots).where(eq(stockLots.id, own.id));
    }
    const composableFamilyName = await this.composableFamilyName(transaction);
    const items = await transaction
      .select({
        familyName: orderItems.productNameSnapshot,
        quantityUnits: orderItems.quantityUnits,
        stockLotId: orderItems.stockLotId,
        variantName: orderItems.variantSnapshot,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));
    for (const item of items) {
      if (item.stockLotId || sameFamily(item.familyName, composableFamilyName)) continue;
      const [lotRow] = await transaction
        .select({ id: stockLots.id })
        .from(stockLots)
        .where(
          and(
            eq(stockLots.salesCycleId, order.salesCycleId),
            order.operatingSiteId
              ? eq(stockLots.operatingSiteId, order.operatingSiteId)
              : undefined,
            eq(stockLots.familyName, item.familyName),
            eq(stockLots.variantName, item.variantName),
            isNull(stockLots.dishSelections),
          ),
        )
        .limit(1);
      const lot = lotRow ? await this.lotAvailability(transaction, lotRow.id) : null;
      if (!lot || lot.available < item.quantityUnits)
        throw new OperationsConflictError(
          `Los menús de ${item.familyName} ${item.variantName} de este pedido ya se vendieron del stock: no se puede reactivar.`,
        );
      await transaction
        .update(stockLots)
        .set({
          quantityUnits: lot.quantityUnits - item.quantityUnits,
          updatedAt: new Date(),
        })
        .where(eq(stockLots.id, lot.id));
    }
  }

  /**
   * De qué ciudad es lo que sobró de un período, por variedad y tamaño: la ciudad que más vendió
   * de eso; si no se vendió, la del menú del período; si no, la primera. Se corrige en Cocina.
   */
  private async leftoverSite(
    executor: Pick<Database, 'select'>,
    cycleId: string,
  ): Promise<(familyName: string, variantName: string) => { id: string; name: string } | null> {
    const sites = await executor
      .select({ id: operatingSites.id, name: operatingSites.displayName })
      .from(operatingSites)
      .orderBy(asc(operatingSites.createdAt));
    const nameOf = new Map(sites.map((site) => [site.id, site.name]));
    const sales = await executor
      .select({
        familyName: orderItems.productNameSnapshot,
        siteId: orders.operatingSiteId,
        units: sql<number>`sum(${orderItems.quantityUnits})::int`,
        variantName: orderItems.variantSnapshot,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(
        and(
          eq(orders.salesCycleId, cycleId),
          inArray(orders.status, ['CONFIRMED', 'READY', 'DELIVERED']),
        ),
      )
      .groupBy(orders.operatingSiteId, orderItems.productNameSnapshot, orderItems.variantSnapshot);
    const [menu] = await executor
      .select({ siteId: weeklyMenus.operatingSiteId })
      .from(weeklyMenus)
      .where(
        and(eq(weeklyMenus.salesCycleId, cycleId), sql`${weeklyMenus.operatingSiteId} is not null`),
      )
      .limit(1);
    const fallback = menu?.siteId ?? sites[0]?.id ?? null;
    return (familyName, variantName) => {
      const best = sales
        .filter((row) => row.familyName === familyName && row.variantName === variantName)
        .sort((left, right) => right.units - left.units)[0];
      const id = best?.siteId ?? fallback;
      return id ? { id, name: nameOf.get(id) ?? '' } : null;
    };
  }

  /**
   * El stock de períodos anteriores (STOCK_LOTS_PLAN.md): los lotes de una ciudad (o de todas), con
   * lo vendido, lo dado de baja y lo que queda. `onlyAvailable`: sólo los que se pueden vender.
   */
  public async listStockLots(input: {
    onlyAvailable?: boolean | undefined;
    operatingSiteId?: string | null | undefined;
  }) {
    const lots = await this.database
      .select({
        createdAt: stockLots.createdAt,
        cycleAlias: salesCycles.alias,
        cycleOpenAt: salesCycles.openAt,
        dishSelections: stockLots.dishSelections,
        expiresAt: stockLots.expiresAt,
        familyName: stockLots.familyName,
        id: stockLots.id,
        notes: stockLots.notes,
        operatingSiteId: stockLots.operatingSiteId,
        operatingSiteName: operatingSites.displayName,
        quantityUnits: stockLots.quantityUnits,
        salesCycleId: stockLots.salesCycleId,
        variantName: stockLots.variantName,
        writtenOffUnits: stockLots.writtenOffUnits,
      })
      .from(stockLots)
      .innerJoin(salesCycles, eq(salesCycles.id, stockLots.salesCycleId))
      .innerJoin(operatingSites, eq(operatingSites.id, stockLots.operatingSiteId))
      .where(
        input.operatingSiteId ? eq(stockLots.operatingSiteId, input.operatingSiteId) : undefined,
      );
    const sold =
      lots.length === 0
        ? []
        : await this.database
            .select({
              lotId: orderItems.stockLotId,
              total: sql<number>`sum(${orderItems.quantityUnits})::int`,
            })
            .from(orderItems)
            .innerJoin(orders, eq(orders.id, orderItems.orderId))
            .where(
              and(
                inArray(
                  orderItems.stockLotId,
                  lots.map((lot) => lot.id),
                ),
                ne(orders.status, 'CANCELLED'),
              ),
            )
            .groupBy(orderItems.stockLotId);
    const soldOf = new Map(sold.map((row) => [row.lotId, row.total]));
    const now = Date.now();
    // Más nuevo primero dentro de cada producto (por la apertura de su período).
    const openAtOf = new Map(lots.map((lot) => [lot.id, lot.cycleOpenAt.getTime()]));
    return lots
      .map((lot) => {
        const soldUnits = soldOf.get(lot.id) ?? 0;
        return {
          available: Math.max(0, lot.quantityUnits - lot.writtenOffUnits - soldUnits),
          createdAt: lot.createdAt,
          cycleAlias: lot.cycleAlias,
          // Los platos de un Intuitivo cancelado que pasó a stock; vacío en una variedad fija.
          dishes: lot.dishSelections ?? [],
          expired: lot.expiresAt.getTime() < now,
          expiresAt: lot.expiresAt,
          familyName: lot.familyName,
          id: lot.id,
          notes: lot.notes,
          operatingSiteId: lot.operatingSiteId,
          operatingSiteName: lot.operatingSiteName,
          quantityUnits: lot.quantityUnits,
          salesCycleId: lot.salesCycleId,
          soldUnits,
          variantName: lot.variantName,
          writtenOffUnits: lot.writtenOffUnits,
        };
      })
      .filter((lot) => !input.onlyAvailable || (lot.available > 0 && !lot.expired))
      .sort(
        (left, right) =>
          compareProducts(left, right) ||
          (openAtOf.get(right.id) ?? 0) - (openAtOf.get(left.id) ?? 0),
      );
  }

  /**
   * El stock de otras semanas, para las planillas de un período (2026-12-18): lo que se vendió en
   * ese período y lo que sigue sin vender, por lote. Ya está cocinado, así que no es parte de lo
   * que hay que producir. Lo que pasó a stock del propio período no va: ya está en su producción.
   */
  public async previousStock(cycleId: string, operatingSiteId: string | null = null) {
    const [cycle] = await this.database
      .select({ openAt: salesCycles.openAt })
      .from(salesCycles)
      .where(eq(salesCycles.id, cycleId))
      .limit(1);
    if (!cycle) throw new OperationsNotFoundError('No se encontró el período de venta');
    const cycles = await this.database
      .select({ id: salesCycles.id, openAt: salesCycles.openAt })
      .from(salesCycles);
    const earlier = new Set(cycles.filter((row) => row.openAt < cycle.openAt).map((row) => row.id));
    const sold = await this.database
      .select({
        lotId: orderItems.stockLotId,
        total: sql<number>`sum(${orderItems.quantityUnits})::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(
        and(
          eq(orders.salesCycleId, cycleId),
          isNotNull(orderItems.stockLotId),
          ne(orders.status, 'CANCELLED'),
        ),
      )
      .groupBy(orderItems.stockLotId);
    const soldOf = new Map(sold.map((row) => [row.lotId, row.total]));
    return (await this.listStockLots({ operatingSiteId }))
      .filter((lot) => lot.salesCycleId !== cycleId)
      .map((lot) => ({
        cycleAlias: lot.cycleAlias,
        familyName: lot.familyName,
        notes: lot.notes,
        operatingSiteName: lot.operatingSiteName,
        remaining: lot.expired || !earlier.has(lot.salesCycleId) ? 0 : lot.available,
        soldInCycle: soldOf.get(lot.id) ?? 0,
        variantName: lot.variantName,
      }))
      .filter((lot) => lot.remaining + lot.soldInCycle > 0);
  }

  /**
   * Cargar a mano un Intuitivo de un período anterior al stock (2026-10-27).
   *
   * Para lo que se cocinó y quedó sin pasar por un pedido cancelado: se elige el período (hasta
   * cuatro meses atrás), los platos de su menú, el tamaño y un nombre. Queda como cualquier lote de
   * Intuitivo: se vende con el Intuitivo de la semana del mismo tamaño, y se da de baja igual. Vence
   * un mes después de cargarlo, no de su período: si no, uno de hace tres meses nacería vencido.
   */
  public async createIntuitivoLot(
    input: {
      dishes: readonly { dishName: string; familyName: string | null; slot: number | null }[];
      name: string;
      operatingSiteId: string;
      quantityUnits: number;
      salesCycleId: string;
      variantName: string;
    },
    context: OperationsContext,
  ) {
    return this.database
      .transaction(async (transaction) => {
        const [cycle] = await transaction
          .select({ alias: salesCycles.alias, openAt: salesCycles.openAt })
          .from(salesCycles)
          .where(eq(salesCycles.id, input.salesCycleId))
          .limit(1);
        if (!cycle) throw new OperationsNotFoundError('No se encontró el período de venta');
        const limit = new Date();
        limit.setMonth(limit.getMonth() - PAST_INTUITIVO_MONTHS);
        if (cycle.openAt < limit)
          throw new OperationsConflictError(
            `Sólo se cargan Intuitivos de los últimos ${String(PAST_INTUITIVO_MONTHS)} meses.`,
          );
        const [site] = await transaction
          .select({ id: operatingSites.id })
          .from(operatingSites)
          .where(eq(operatingSites.id, input.operatingSiteId))
          .limit(1);
        if (!site) throw new OperationsNotFoundError('No se encontró la ciudad');

        // Los platos tienen que ser del menú de ese período (de la semana general o de una ciudad).
        const served = new Set(
          (
            await transaction
              .selectDistinct({ dishName: weeklyMenuItems.dishName })
              .from(weeklyMenuItems)
              .innerJoin(
                weeklyMenuOfferings,
                eq(weeklyMenuOfferings.id, weeklyMenuItems.offeringId),
              )
              .innerJoin(weeklyMenus, eq(weeklyMenus.id, weeklyMenuOfferings.weeklyMenuId))
              .where(eq(weeklyMenus.salesCycleId, input.salesCycleId))
          ).map((row) => row.dishName),
        );
        const unknown = input.dishes.find((dish) => !served.has(dish.dishName));
        if (unknown)
          throw new OperationsConflictError(
            `"${unknown.dishName}" no está en el menú de ${cycle.alias}.`,
          );

        const familyName = await this.composableFamilyName(transaction);
        const [lot] = await transaction
          .insert(stockLots)
          .values({
            actorUserId: context.actorUserId ?? null,
            dishSelections: input.dishes.map((dish) => ({ ...dish })),
            expiresAt: new Date(Date.now() + LOT_LIFETIME_MS),
            familyName,
            notes: input.name,
            operatingSiteId: input.operatingSiteId,
            quantityUnits: input.quantityUnits,
            salesCycleId: input.salesCycleId,
            variantName: input.variantName,
          })
          .returning({ id: stockLots.id });
        if (!lot) throw new Error('Stock lot insert did not return a row');
        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'stock_lot.created',
          actor: auditActor(context),
          after: {
            dishes: input.dishes.map((dish) => dish.dishName),
            name: input.name,
            quantityUnits: input.quantityUnits,
            variantName: input.variantName,
          },
          before: null,
          correlationId: context.correlationId,
          entityId: lot.id,
          entityType: 'stock_lot',
          metadata: { cycle: cycle.alias, family: familyName },
          requestId: context.requestId,
          source: context.source,
        });
        return { id: lot.id };
      })
      .catch(translateDatabaseConflict);
  }

  /**
   * Corregir un lote: cuántas viandas tiene (no menos de lo vendido y dado de baja), dar de baja lo
   * que queda, o pasarlo a otra ciudad. Queda en la auditoría.
   */
  public async updateStockLot(
    lotId: string,
    input: {
      operatingSiteId?: string | undefined;
      quantityUnits?: number | undefined;
      writeOffRemaining?: boolean | undefined;
    },
    context: OperationsContext,
  ) {
    return this.database
      .transaction(async (transaction) => {
        const lot = await this.lotAvailability(transaction, lotId);
        if (!lot) throw new OperationsNotFoundError('No se encontró ese stock.');
        const set: Partial<typeof stockLots.$inferInsert> = { updatedAt: new Date() };
        if (input.quantityUnits !== undefined) {
          const floor = lot.soldUnits + lot.writtenOffUnits;
          if (input.quantityUnits < floor)
            throw new OperationsConflictError(
              `No puede tener menos de ${String(floor)}: ya se vendieron ${String(lot.soldUnits)} y se dieron de baja ${String(lot.writtenOffUnits)}.`,
            );
          set.quantityUnits = input.quantityUnits;
        }
        if (input.writeOffRemaining)
          set.writtenOffUnits = (set.quantityUnits ?? lot.quantityUnits) - lot.soldUnits;
        if (input.operatingSiteId) set.operatingSiteId = input.operatingSiteId;
        await transaction.update(stockLots).set(set).where(eq(stockLots.id, lotId));
        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'stock_lot.updated',
          actor: auditActor(context),
          after: {
            operatingSiteId: input.operatingSiteId ?? null,
            quantityUnits: input.quantityUnits ?? null,
            writeOffRemaining: input.writeOffRemaining ?? false,
          },
          before: {
            operatingSiteId: lot.operatingSiteId,
            quantityUnits: lot.quantityUnits,
            writtenOffUnits: lot.writtenOffUnits,
          },
          correlationId: context.correlationId,
          entityId: lotId,
          entityType: 'stock_lot',
          metadata: { cycle: lot.cycleAlias, family: lot.familyName, variant: lot.variantName },
          requestId: context.requestId,
          source: context.source,
        });
      })
      .catch(translateDatabaseConflict);
  }

  /**
   * Guardar el stock del período: lo que se manda reemplaza lo que había (con cero se saca esa
   * variedad). Queda auditado con el antes y el después.
   */
  public async setProductionStock(
    cycleId: string,
    // El stock es de una ciudad (STOCK_POR_CIUDAD_PLAN.md): se reemplaza sólo el de ésa.
    operatingSiteId: string,
    entries: readonly { familyName: string; quantityUnits: number; variantName: string }[],
    context: OperationsContext,
  ) {
    return this.database.transaction(async (transaction) => {
      const [cycle] = await transaction
        .select({ id: salesCycles.id })
        .from(salesCycles)
        .where(eq(salesCycles.id, cycleId))
        .limit(1);
      if (!cycle) throw new OperationsNotFoundError('No se encontró el período de venta');
      const before = await transaction
        .select({
          familyName: productionStock.familyName,
          quantityUnits: productionStock.quantityUnits,
          variantName: productionStock.variantName,
        })
        .from(productionStock)
        .where(
          and(
            eq(productionStock.salesCycleId, cycleId),
            eq(productionStock.operatingSiteId, operatingSiteId),
            eq(productionStock.origin, 'planned'),
          ),
        );
      // Sólo el stock propio del período y de esta ciudad: lo de las otras no se toca.
      await transaction
        .delete(productionStock)
        .where(
          and(
            eq(productionStock.salesCycleId, cycleId),
            eq(productionStock.operatingSiteId, operatingSiteId),
            eq(productionStock.origin, 'planned'),
          ),
        );
      const merged = new Map<
        string,
        { familyName: string; quantityUnits: number; variantName: string }
      >();
      for (const entry of entries) {
        const familyName = entry.familyName.trim();
        const variantName = entry.variantName.trim();
        if (!familyName || !variantName) continue;
        const key = surplusKey(familyName, variantName);
        const current = merged.get(key);
        merged.set(key, {
          familyName,
          quantityUnits: (current?.quantityUnits ?? 0) + entry.quantityUnits,
          variantName,
        });
      }
      const rows = [...merged.values()].filter((row) => row.quantityUnits > 0);
      if (rows.length > 0) {
        await transaction.insert(productionStock).values(
          rows.map((row) => ({
            ...row,
            actorUserId: context.actorUserId ?? null,
            operatingSiteId,
            salesCycleId: cycleId,
          })),
        );
      }
      await new AuditService(new PostgresAuditSink(transaction)).record({
        action: 'production.stock_updated',
        actor: auditActor(context),
        after: rows,
        before,
        correlationId: context.correlationId,
        entityId: cycleId,
        entityType: 'sales_cycle',
        metadata: { operatingSiteId },
        requestId: context.requestId,
        source: context.source,
      });
      return rows;
    });
  }

  public async surplusReport(cycleId: string, operatingSiteId: string | null = null) {
    const [cycle] = await this.database
      .select({ alias: salesCycles.alias, id: salesCycles.id })
      .from(salesCycles)
      .where(eq(salesCycles.id, cycleId))
      .limit(1);
    if (!cycle) throw new OperationsNotFoundError('No se encontró el período de venta');
    const coefficientPercent = await this.surplusCoefficientPercent(this.database);
    const rows = await this.surplusRows(this.database, cycleId, operatingSiteId);
    return {
      coefficientPercent,
      cycle,
      generatedAt: new Date(),
      items: [...rows.values()].sort(compareProducts),
    };
  }

  // Called from order creation when `source === 'opportunity_sale'`: the same computation the
  // surplus report shows, so the operator cannot sell more than the report says is available.
  private async assertOpportunitySaleAvailability(
    transaction: DatabaseTransaction,
    cycleId: string,
    // La ciudad del pedido: se vende de su stock, no del de otra (STOCK_POR_CIUDAD_PLAN.md).
    operatingSiteId: string | null,
    items: readonly ResolvedOrderItem[],
  ) {
    const requested = new Map<string, number>();
    for (const item of items) {
      const key = surplusKey(item.productNameSnapshot, item.variantSnapshot);
      requested.set(key, (requested.get(key) ?? 0) + item.quantityUnits);
    }
    const rows = await this.surplusRows(transaction, cycleId, operatingSiteId);
    for (const [key, quantity] of requested) {
      const [familyName, variantName] = parseSurplusKey(key);
      const available = rows.get(key)?.disponible ?? 0;
      if (quantity > available) {
        throw new OperationsConflictError(
          available === 0
            ? `No queda stock de ${familyName} ${variantName} en esta ciudad.`
            : `No alcanza el stock de ${familyName} ${variantName}: quedan ${available} y el ` +
                `pedido lleva ${quantity}.`,
        );
      }
    }
  }

  // "Dar de baja remanente": excedente that will not sell, removed from what future opportunity
  // sales can draw from. Never carried to the next cycle — nothing here reads across `salesCycleId`.
  public async writeOffSurplus(
    cycleId: string,
    // La baja es del stock de una ciudad (STOCK_POR_CIUDAD_PLAN.md).
    operatingSiteId: string,
    entries: readonly {
      familyName: string;
      quantityUnits: number;
      reason: string;
      variantName: string;
    }[],
    context: OperationsContext,
  ) {
    if (entries.length === 0) throw new OperationsConflictError('Informá al menos una baja.');
    return this.database
      .transaction(async (transaction) => {
        const [cycle] = await transaction
          .select({ id: salesCycles.id })
          .from(salesCycles)
          .where(eq(salesCycles.id, cycleId))
          .limit(1);
        if (!cycle) throw new OperationsNotFoundError('No se encontró el período de venta');

        const rows = await this.surplusRows(transaction, cycleId, operatingSiteId);
        for (const entry of entries) {
          const key = surplusKey(entry.familyName, entry.variantName);
          const row = rows.get(key);
          const available = row?.disponible ?? 0;
          if (entry.quantityUnits > available) {
            throw new OperationsConflictError(
              `No hay suficiente excedente disponible de ${entry.familyName} ${entry.variantName} ` +
                `(disponible: ${available}).`,
            );
          }
          // Reflected locally so a second entry for the same pair in this call cannot double-spend it.
          if (row) row.disponible -= entry.quantityUnits;
        }

        await transaction.insert(surplusWriteoffs).values(
          entries.map((entry) => ({
            actorUserId: context.actorUserId ?? null,
            familyName: entry.familyName,
            operatingSiteId,
            quantityUnits: entry.quantityUnits,
            reason: entry.reason,
            salesCycleId: cycleId,
            variantName: entry.variantName,
          })),
        );

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'surplus.written_off',
          actor: auditActor(context),
          after: { entries: [...entries], operatingSiteId },
          correlationId: context.correlationId,
          entityId: cycleId,
          entityType: 'sales_cycle',
          requestId: context.requestId,
          source: context.source,
        });

        const refreshed = await this.surplusRows(transaction, cycleId, operatingSiteId);
        return [...refreshed.values()].sort(compareProducts);
      })
      .catch(translateDatabaseConflict);
  }

  // "Estadísticas": decision-making rollups over orders. A cancelled order was never real demand,
  // so it's excluded everywhere here — the same posture the rest of the app takes (e.g. it's
  // filtered out of "Tomar y confirmar pedidos"'s in-motion list). Grouped by sales cycle rather
  // than by the individual weeklyMenu row, since a cycle's regional distributions are separate
  // weeklyMenu rows sharing one alias — "por semana" is the meaningful decision-making unit, not
  // "por copia regional del menú".
  /** El análisis contable por período y ciudad, y lo que usan los gráficos del carrusel. */
  public getStatsPeriods(filters: {
    from?: string | undefined;
    operatingSiteId?: string | undefined;
    to?: string | undefined;
  }) {
    return statsPeriods(this.database, filters);
  }

  /** "Lo que pasó": los eventos del período en curso, para el feed de Estadísticas. */
  public getStatsEvents(filters: { now?: Date; operatingSiteId?: string | undefined }) {
    return statsEvents(this.database, {
      operatingSiteId: filters.operatingSiteId ?? null,
      ...(filters.now ? { now: filters.now } : {}),
    });
  }

  public async getStatsOverview(filters: {
    from?: string | undefined;
    operatingSiteId?: string | undefined;
    to?: string | undefined;
  }) {
    const scope = and(
      ne(orders.status, 'CANCELLED'),
      // El stock no es venta: no suma a las estadísticas.
      notStockCustomer,
      filters.from ? gte(orders.deliveryDate, filters.from) : undefined,
      filters.to ? lte(orders.deliveryDate, filters.to) : undefined,
      filters.operatingSiteId ? eq(orders.operatingSiteId, filters.operatingSiteId) : undefined,
    );

    const globalTotalsQuery = this.database
      .select({
        orderCount: sql<number>`count(*)`,
        revenueMinor: sql<number>`coalesce(sum(${orders.totalMinor}), 0)`,
      })
      .from(orders)
      .where(scope);

    const statusBreakdownQuery = this.database
      .select({ count: sql<number>`count(*)`, status: orders.status })
      .from(orders)
      .where(scope)
      .groupBy(orders.status);

    const byZoneQuery = this.database
      .select({
        operatingSiteId: orders.operatingSiteId,
        operatingSiteName: operatingSites.displayName,
        orderCount: sql<number>`count(*)`,
        revenueMinor: sql<number>`coalesce(sum(${orders.totalMinor}), 0)`,
      })
      .from(orders)
      .innerJoin(operatingSites, eq(operatingSites.id, orders.operatingSiteId))
      .where(scope)
      .groupBy(orders.operatingSiteId, operatingSites.displayName)
      .orderBy(desc(sql`sum(${orders.totalMinor})`));

    const byCycleQuery = this.database
      .select({
        cycleAlias: salesCycles.alias,
        orderCount: sql<number>`count(*)`,
        revenueMinor: sql<number>`coalesce(sum(${orders.totalMinor}), 0)`,
        salesCycleId: orders.salesCycleId,
      })
      .from(orders)
      .innerJoin(salesCycles, eq(salesCycles.id, orders.salesCycleId))
      .where(scope)
      .groupBy(orders.salesCycleId, salesCycles.alias)
      .orderBy(desc(sql`sum(${orders.totalMinor})`));

    const bySizeQuery = this.database
      .select({
        revenueMinor: sql<number>`coalesce(sum(${orderItems.totalMinor}), 0)`,
        sizeName: orderItems.variantSnapshot,
        units: sql<number>`coalesce(sum(${orderItems.quantityUnits}), 0)`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(scope)
      .groupBy(orderItems.variantSnapshot)
      .orderBy(desc(sql`sum(${orderItems.totalMinor})`));

    // Daily series, for a trend line rather than only totals: "cuánto vendimos" answers less than
    // "cuándo". Grouped by delivery date, the same date the window filters on, so a point on the
    // chart and the window boundary always mean the same thing.
    const byDayQuery = this.database
      .select({
        day: orders.deliveryDate,
        orderCount: sql<number>`count(*)`,
        revenueMinor: sql<number>`coalesce(sum(${orders.totalMinor}), 0)`,
      })
      .from(orders)
      .where(scope)
      .groupBy(orders.deliveryDate)
      .orderBy(asc(orders.deliveryDate));

    // Variety demand, which drives what the kitchen actually plans — bySize alone says how much
    // but not what.
    const byVarietyQuery = this.database
      .select({
        familyName: orderItems.productNameSnapshot,
        revenueMinor: sql<number>`coalesce(sum(${orderItems.totalMinor}), 0)`,
        units: sql<number>`coalesce(sum(${orderItems.quantityUnits}), 0)`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(scope)
      .groupBy(orderItems.productNameSnapshot)
      .orderBy(desc(sql`sum(${orderItems.totalMinor})`));

    const customerTotalsQuery = this.database
      .select({ customerCount: sql<number>`count(distinct ${orders.customerId})` })
      .from(orders)
      .where(scope);

    // Eight independent reads over the same scope. Run sequentially they cost eight round trips;
    // measured against Neon that was ~660ms of pure latency for ~1ms of actual query time.
    const [
      globalTotalsRows,
      statusBreakdown,
      byZone,
      byCycle,
      bySize,
      byDay,
      byVariety,
      customerTotalsRows,
    ] = await Promise.all([
      globalTotalsQuery,
      statusBreakdownQuery,
      byZoneQuery,
      byCycleQuery,
      bySizeQuery,
      byDayQuery,
      byVarietyQuery,
      customerTotalsQuery,
    ]);
    const globalTotals = globalTotalsRows[0];
    const customerTotals = customerTotalsRows[0];

    const orderCount = Number(globalTotals?.orderCount ?? 0);
    const revenueMinor = Number(globalTotals?.revenueMinor ?? 0);
    const customerCount = Number(customerTotals?.customerCount ?? 0);

    return {
      byDay: byDay.map((row) => ({
        ...row,
        orderCount: Number(row.orderCount),
        revenueMinor: Number(row.revenueMinor),
      })),
      /*
       * El nombre sale del snapshot del ítem —el nombre tal como estaba el día que se vendió—, así
       * que una semana cargada con "MENÚ REAL" y otra con "Menú Real" partían el mismo menú en dos
       * porciones de la torta. Se juntan al leer: el informe no puede depender de con qué caja se
       * tipeó el menú esa semana.
       */
      byVariety: mergeByLooseName(
        byVariety.map((row) => ({
          ...row,
          revenueMinor: Number(row.revenueMinor),
          units: Number(row.units),
        })),
        'familyName',
        ['units', 'revenueMinor'],
      ).sort((left, right) => right.revenueMinor - left.revenueMinor),
      byCycle: byCycle.map((row) => ({
        ...row,
        orderCount: Number(row.orderCount),
        revenueMinor: Number(row.revenueMinor),
      })),
      // Mismo problema y misma solución: "400 g" y "400 G" son el mismo tamaño.
      bySize: mergeByLooseName(
        bySize.map((row) => ({
          ...row,
          revenueMinor: Number(row.revenueMinor),
          units: Number(row.units),
        })),
        'sizeName',
        ['units', 'revenueMinor'],
      ).sort((left, right) => right.revenueMinor - left.revenueMinor),
      byZone: byZone.map((row) => ({
        ...row,
        orderCount: Number(row.orderCount),
        revenueMinor: Number(row.revenueMinor),
      })),
      global: {
        averageOrderValueMinor: orderCount > 0 ? Math.round(revenueMinor / orderCount) : 0,
        currency: 'ARS',
        customerCount,
        // Repeat rate proxy: more orders than distinct customers means someone ordered twice.
        ordersPerCustomer:
          customerCount > 0 ? Math.round((orderCount / customerCount) * 100) / 100 : 0,
        orderCount,
        revenueMinor,
        statusBreakdown: statusBreakdown.map((row) => ({ ...row, count: Number(row.count) })),
      },
    };
  }
}
