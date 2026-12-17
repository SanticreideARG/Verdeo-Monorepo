import { LABEL_FIELDS, LABEL_LAYOUTS, NAME_POSITIONS } from '@verdeo/labels';
import { z } from 'zod';

import { IsoDateTimeSchema, UuidSchema } from './common.js';
import { AppliedTagSchema } from './tags.js';

const RequiredTextSchema = z.string().trim().min(1).max(200);
const OptionalTextSchema = z.string().trim().max(500).optional();
const ConfigurableKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-zA-Z][a-zA-Z0-9_.-]*$/);

export const OrderStatusSchema = z.enum(['DRAFT', 'CONFIRMED', 'READY', 'DELIVERED', 'CANCELLED']);
export const OrderSourceSchema = z.enum([
  'web',
  'whatsapp',
  'instagram',
  'facebook',
  'email',
  'phone',
  /*
   * Ya no se ofrece al cargar un pedido, pero sigue siendo un valor válido: era la opción por
   * defecto y los 230 pedidos que hay lo tienen. `source` se valida también al leer, así que
   * sacarlo del enum no "limpiaría" nada — haría que el historial entero dejara de poder leerse.
   */
  'manual',
  /*
   * Pedidos creados al importar una planilla.
   *
   * Faltaba en esta lista, y faltar acá no rompe al escribir sino al LEER: `source` se valida al
   * leer el pedido, y la lista de pedidos parsea cada uno con ese esquema. Un solo pedido con un
   * origen que no está acá hacía fallar con un 500 la pantalla de Pedidos entera. Pasó inadvertido
   * porque el importador pasaba el valor con un `as never` que apagaba la comprobación de tipos.
   */
  'spreadsheet_import',
  'opportunity_sale',
  // Referral ("recomendación") — a distinct origin from opportunity_sale, which stays load-bearing
  // for surplus stock validation and the "vendido por oportunidad" report metric.
  'referral',
]);

export const CustomerIdentityCreateRequestSchema = z.object({
  primary: z.boolean().default(false),
  source: ConfigurableKeySchema.default('manual'),
  type: ConfigurableKeySchema,
  value: z.string().trim().min(1).max(320),
  verified: z.boolean().default(false),
});

export const CustomerIdentityUpdateRequestSchema = z
  .object({
    active: z.boolean().optional(),
    primary: z.boolean().optional(),
    value: z.string().trim().min(1).max(320).optional(),
    verified: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'No hay cambios para aplicar.' });

const CustomerAddressFieldsSchema = z.object({
  accessNotes: z.string().trim().max(1_000).optional(),
  /** Cuándo recibe en este domicilio: "después de las 18", "de 9 a 13". Lo lee quien reparte. */
  deliveryWindow: z.string().trim().max(200).optional(),
  // Written locality: descriptive, and may name a town other than the operation itself.
  city: z.string().trim().max(120).optional(),
  geocodingStatus: ConfigurableKeySchema.default('NEEDS_LOCATION'),
  // Mandatory operational anchor (ADR-031).
  geographicZoneId: UuidSchema,
  label: RequiredTextSchema,
  latitude: z.number().min(-90).max(90).optional(),
  locationUrl: z.url().max(2_000).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  operationalZone: z.string().trim().max(120).optional(),
  primary: z.boolean().default(false),
  propertyType: z.string().trim().max(80).optional(),
  sector: z.string().trim().max(120).optional(),
  source: ConfigurableKeySchema.default('manual'),
  // Línea 2: piso, depto, timbre, barrio, detalles. Se llamaba "unidad"; ahora entra todo eso.
  unit: z.string().trim().max(300).optional(),
  writtenAddress: z.string().trim().min(4).max(500),
});

export const CustomerAddressCreateRequestSchema = CustomerAddressFieldsSchema.refine(
  (value) =>
    (value.latitude === undefined && value.longitude === undefined) ||
    (value.latitude !== undefined && value.longitude !== undefined),
  { message: 'Latitud y longitud deben informarse juntas.' },
);

export const CustomerAddressUpdateRequestSchema = z
  .object({
    accessNotes: z.string().trim().max(1_000).nullable().optional(),
    deliveryWindow: z.string().trim().max(200).nullable().optional(),
    active: z.boolean().optional(),
    city: z.string().trim().max(120).nullable().optional(),
    geocodingStatus: ConfigurableKeySchema.optional(),
    label: RequiredTextSchema.optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    locationUrl: z.url().max(2_000).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    operationalZone: z.string().trim().max(120).nullable().optional(),
    primary: z.boolean().optional(),
    propertyType: z.string().trim().max(80).nullable().optional(),
    sector: z.string().trim().max(120).nullable().optional(),
    source: ConfigurableKeySchema.optional(),
    unit: z.string().trim().max(300).nullable().optional(),
    writtenAddress: z.string().trim().min(4).max(500).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'No hay cambios para aplicar.' })
  .refine(
    (value) =>
      (value.latitude === undefined && value.longitude === undefined) ||
      (value.latitude !== undefined && value.longitude !== undefined),
    { message: 'Latitud y longitud deben informarse juntas.' },
  );

export const CustomerPreferenceCreateRequestSchema = z.object({
  category: ConfigurableKeySchema,
  source: ConfigurableKeySchema.default('manual'),
  value: z.string().trim().min(1).max(500),
});

export const CustomerPreferenceUpdateRequestSchema = z
  .object({
    active: z.boolean().optional(),
    category: ConfigurableKeySchema.optional(),
    value: z.string().trim().min(1).max(500).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'No hay cambios para aplicar.' });

export const CustomerRestrictionCreateRequestSchema = z.object({
  reason: z.string().trim().min(3).max(1_000),
  type: ConfigurableKeySchema,
});

export const CustomerRestrictionUpdateRequestSchema = z.object({
  active: z.boolean(),
  reason: z.string().trim().min(3).max(1_000).optional(),
});

export const CustomerCreateRequestSchema = z.object({
  addresses: z.array(CustomerAddressCreateRequestSchema).max(20).default([]),
  displayName: RequiredTextSchema,
  /** "NUEVO" a mano al crearlo (2026-10-27): false si ya era cliente antes del sistema. */
  isNewOverride: z.boolean().nullable().optional(),
  email: z.email().max(320).optional(),
  firstName: z.string().trim().max(100).optional(),
  identities: z.array(CustomerIdentityCreateRequestSchema).max(20).default([]),
  internalNotes: z.string().trim().max(5_000).optional(),
  lastName: z.string().trim().max(100).optional(),
  phone: z
    .string()
    .trim()
    .min(6)
    .max(40)
    .refine((value) => value.replace(/\D/g, '').length >= 6, {
      message: 'El teléfono debe contener al menos seis dígitos.',
    })
    .optional(),
  // Dietary restrictions checked at intake time (e.g. "sin ajo"/"sin semillas") — the type is free
  // text like every other configurable key in this domain, never a hardcoded enum.
  restrictions: z.array(CustomerRestrictionCreateRequestSchema).max(20).default([]),
});

/** A normalized row received from the contact spreadsheet importer. */
export const CustomerImportRequestSchema = z.object({
  customers: z.array(CustomerCreateRequestSchema).min(1).max(500),
});

/**
 * Cómo quedó cada fila de una planilla de clientes, para conciliar antes y después de importar.
 *
 * - `new`: no hay nadie con ese WhatsApp, teléfono o correo; se crea.
 * - `existing`: ya hay un cliente con alguno de esos datos (aunque esté archivado, o el número esté
 *   escrito distinto); no se crea otro.
 * - `repeated`: el mismo dato aparece en una fila anterior de la planilla.
 */
export const CustomerImportRowSchema = z.object({
  address: z.string().nullable(),
  displayName: z.string(),
  match: z
    .object({
      customerId: UuidSchema,
      displayName: z.string(),
      matchedBy: z.enum(['address', 'email', 'name', 'phone', 'whatsapp']),
      status: z.string(),
    })
    .nullable(),
  neighborhood: z.string().nullable(),
  notes: z.string().nullable(),
  phone: z.string().nullable(),
  repeatedOfRow: z.number().int().positive().nullable(),
  rowNumber: z.number().int().positive(),
  status: z.enum(['existing', 'new', 'repeated']),
  /** La zona del domicilio, cuando se importa una operación entera. */
  zone: z.string().nullable().optional(),
  /** Lo que se cargó igual pero conviene revisar: un celular con dígitos de más o de menos. */
  warnings: z.array(z.string()).optional(),
});

export const CustomerImportPreviewResponseSchema = z.object({
  rows: z.array(CustomerImportRowSchema),
});

export const CustomerImportResponseSchema = z.object({
  imported: z.number().int().nonnegative(),
  rows: z.array(CustomerImportRowSchema).default([]),
  skipped: z.number().int().nonnegative().default(0),
});

export const CustomerUpdateRequestSchema = z
  .object({
    displayName: RequiredTextSchema.optional(),
    firstName: z.string().trim().max(100).nullable().optional(),
    internalNotes: z.string().trim().max(5_000).nullable().optional(),
    // "NUEVO" a mano; null vuelve al cálculo automático.
    isNewOverride: z.boolean().nullable().optional(),
    lastName: z.string().trim().max(100).nullable().optional(),
    status: ConfigurableKeySchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'No hay cambios para aplicar.' });

/**
 * Qué pasó al eliminar un cliente.
 *
 * Un cliente sin pedidos se borra de verdad; uno con pedidos se archiva, porque borrarlo se llevaría
 * puesto el historial de venta. La respuesta dice cuál de las dos cosas pasó —y cuántos pedidos
 * tenía— para que la pantalla lo pueda explicar en vez de que quien tocó el botón tenga que
 * adivinar por qué el nombre sigue apareciendo.
 */
export const CustomerDeleteResponseSchema = z.object({
  orderCount: z.number().int(),
  outcome: z.enum(['ARCHIVED', 'DELETED']),
});

const QueryFlagSchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

export const CustomerListQuerySchema = z.object({
  cursor: UuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  search: z.string().trim().max(200).optional(),
  status: ConfigurableKeySchema.optional(),
  /*
   * Clientes 2 (2026-11-07): con `sort` u `offset` la lista pagina por desplazamiento, ordena,
   * filtra y trae por fila pedidos, último pedido, gastado, deuda, zona, barrio y domicilio.
   */
  sort: z.enum(['name', 'last_order', 'orders', 'spent', 'created']).optional(),
  offset: z.coerce.number().int().min(0).max(1_000_000).optional(),
  zoneId: UuidSchema.optional(),
  neighborhoodId: UuidSchema.optional(),
  isNew: QueryFlagSchema,
  withDebt: QueryFlagSchema,
  unlocated: QueryFlagSchema,
  inactiveWeeks: z.coerce.number().int().min(1).max(104).optional(),
});

/** Same filters as the list, minus paging (an export walks every page) plus the column choice. */
export const CustomerExportQuerySchema = z.object({
  // Comma-separated column keys, validated against the server's catalog rather than here: the
  // catalog is what knows how to render each one, so it owns which keys are real.
  columns: z.string().trim().max(2_000).optional(),
  search: z.string().trim().max(200).optional(),
  status: ConfigurableKeySchema.optional(),
});

export const CustomerSummarySchema = z.object({
  createdAt: IsoDateTimeSchema,
  displayName: z.string(),
  email: z.string().nullable().optional(),
  id: UuidSchema,
  phone: z.string().nullable().optional(),
  whatsapp: z.string().nullable().optional(),
  status: z.string(),
  // Sólo en la lista de Clientes 2 (con `sort` u `offset`).
  currency: z.string().nullable().optional(),
  debtMinor: z.number().optional(),
  isNew: z.boolean().optional(),
  lastOrderDate: z.string().nullable().optional(),
  located: z.boolean().nullable().optional(),
  neighborhoodName: z.string().nullable().optional(),
  orderCount: z.number().int().optional(),
  primaryAddress: z.string().nullable().optional(),
  siteName: z.string().nullable().optional(),
  spentMinor: z.number().optional(),
  zoneName: z.string().nullable().optional(),
});

export const CustomerListResponseSchema = z.object({
  items: z.array(CustomerSummarySchema),
  nextCursor: UuidSchema.nullable().default(null),
  /** Desde dónde sigue la lista de Clientes 2; null si no hay más. */
  nextOffset: z.number().int().nonnegative().nullable().default(null),
  /** Cuántos hay en total; con cursor, sólo en la primera página sin búsqueda. */
  total: z.number().int().nonnegative().nullable().default(null),
});

export const CustomerIdentitySchema = z.object({
  active: z.boolean(),
  createdAt: IsoDateTimeSchema,
  id: UuidSchema,
  primary: z.boolean(),
  source: z.string(),
  type: z.string(),
  value: z.string(),
  verified: z.boolean(),
});

export const CustomerAddressSchema = z.object({
  accessNotes: z.string().nullable(),
  deliveryWindow: z.string().nullable(),
  active: z.boolean(),
  city: z.string().nullable(),
  createdAt: IsoDateTimeSchema,
  geocodingStatus: z.string(),
  geographicZoneId: UuidSchema,
  id: UuidSchema,
  label: z.string(),
  latitude: z.number().nullable(),
  locationUrl: z.string().nullable(),
  longitude: z.number().nullable(),
  operationalZone: z.string().nullable(),
  primary: z.boolean(),
  propertyType: z.string().nullable(),
  sector: z.string().nullable(),
  source: z.string(),
  unit: z.string().nullable(),
  writtenAddress: z.string(),
});

export const AddressGeocodingCreateRequestSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(200),
});

export const GeocodingCandidateSchema = z.object({
  city: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  formattedAddress: z.string(),
  id: UuidSchema,
  latitude: z.number().min(-90).max(90),
  locationUrl: z.string().nullable(),
  longitude: z.number().min(-180).max(180),
  sector: z.string().nullable(),
});

export const GeocodingRequestStatusSchema = z.enum([
  'PENDING',
  'CANDIDATES',
  'NO_MATCH',
  'FAILED',
  'CONFIRMED',
  'REJECTED',
  'SUPERSEDED',
]);

export const AddressGeocodingRequestSchema = z.object({
  candidates: z.array(GeocodingCandidateSchema),
  createdAt: IsoDateTimeSchema,
  errorCode: z.string().nullable(),
  id: UuidSchema,
  providerKey: z.string(),
  selectedCandidateId: UuidSchema.nullable(),
  status: GeocodingRequestStatusSchema,
  updatedAt: IsoDateTimeSchema,
});

export const AddressGeocodingConfirmRequestSchema = z
  .object({
    candidateId: UuidSchema.optional(),
    city: z.string().trim().max(120).nullable().optional(),
    latitude: z.number().min(-90).max(90).optional(),
    locationUrl: z.url().max(2_000).nullable().optional(),
    longitude: z.number().min(-180).max(180).optional(),
    operationalZone: z.string().trim().min(1).max(120).nullable().optional(),
    sector: z.string().trim().max(120).nullable().optional(),
    /**
     * La dirección tal como la devolvió el geocodificador.
     *
     * Lo que escribe quien toma el pedido es lo que dictó el cliente por teléfono: "san martin 1234
     * dpto 2", sin tildes, con la calle a medias. El geocodificador ya resolvió cuál es, así que al
     * confirmar se puede dejar escrita su versión —"Av. San Martín 1234, Neuquén"—, que es la que
     * después lee quien reparte. Opcional: si quien confirma prefiere su propia redacción, no se
     * toca.
     */
    writtenAddress: z.string().trim().min(4).max(500).optional(),
  })
  .refine(
    (value) =>
      value.candidateId !== undefined ||
      (value.latitude !== undefined && value.longitude !== undefined),
    { message: 'Seleccioná un candidato o indicá coordenadas corregidas.' },
  )
  .refine(
    (value) =>
      (value.latitude === undefined && value.longitude === undefined) ||
      (value.latitude !== undefined && value.longitude !== undefined),
    { message: 'Latitud y longitud deben informarse juntas.' },
  );

export const AddressGeocodingRejectRequestSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const CustomerPreferenceSchema = z.object({
  active: z.boolean(),
  category: z.string(),
  createdAt: IsoDateTimeSchema,
  id: UuidSchema,
  source: z.string(),
  value: z.string(),
});

export const CustomerRestrictionSchema = z.object({
  active: z.boolean(),
  createdAt: IsoDateTimeSchema,
  id: UuidSchema,
  reason: z.string(),
  resolvedAt: IsoDateTimeSchema.nullable(),
  type: z.string(),
});

export const CustomerOrderSummarySchema = z.object({
  createdAt: IsoDateTimeSchema,
  currency: z.string(),
  // El período del pedido, para leer el historial por semana.
  cycleAlias: z.string().nullable().default(null),
  deliveryDate: z.iso.date(),
  id: UuidSchema,
  /** Qué llevó: variedad, tamaño y cantidad; en un Intuitivo, los platos que eligió. */
  items: z
    .array(
      z.object({
        dishes: z.array(z.string()),
        familyName: z.string(),
        quantityUnits: z.number().int(),
        variantName: z.string(),
      }),
    )
    .default([]),
  publicNumber: z.string(),
  source: z.string().default('manual'),
  // La dirección del pedido cuando no quedó guardada como domicilio del cliente.
  unsavedAddress: z.string().nullable().default(null),
  status: OrderStatusSchema,
  totalMinor: z.number().int(),
});

export const CustomerDetailSchema = CustomerSummarySchema.extend({
  addresses: z.array(CustomerAddressSchema).optional(),
  isNew: z.boolean().default(false),
  /** Sus tags propios: marcan todos sus pedidos (2026-11-28). */
  tags: z.array(AppliedTagSchema).default([]),
  isNewOverride: z.boolean().nullable().default(null),
  firstName: z.string().nullable(),
  identities: z.array(CustomerIdentitySchema).optional(),
  internalNotes: z.string().nullable().optional(),
  lastName: z.string().nullable(),
  orders: z.array(CustomerOrderSummarySchema),
  preferences: z.array(CustomerPreferenceSchema).optional(),
  restrictions: z.array(CustomerRestrictionSchema).optional(),
  updatedAt: IsoDateTimeSchema,
});

// "Mi cuenta" self-service: everything in CustomerDetailSchema is the customer's own data (their
// addresses, identities, dietary restrictions) except `internalNotes`, which is free-text staff
// annotation about the customer (gated behind customers.view_sensitive for staff) and was never
// meant for the subject to read.
/**
 * A domicilio as its owner sees it: what they wrote, and nothing an operator added on top.
 *
 * Access notes, operational zone, sector, geocoding status and confirmed coordinates are the
 * operator's working annotations about the address — useful for routing, not the customer's
 * business, and in the case of access notes ("portero no atiende", "tocar timbre del 3B") not
 * something anyone wants read back to them.
 */
export const CustomerSelfAddressSchema = z.object({
  city: z.string().nullable(),
  geographicZoneId: UuidSchema,
  id: UuidSchema,
  label: z.string(),
  // The customer's own shared pin, which is theirs to set and change.
  locationUrl: z.string().nullable(),
  primary: z.boolean(),
  unit: z.string().nullable(),
  writtenAddress: z.string(),
});

/**
 * What a customer may write about their own address.
 *
 * Deliberately narrower than the operator's version: the update schema used by the dashboard
 * accepts operationalZone, sector, accessNotes, geocodingStatus and coordinates, and a customer
 * reaching those could overwrite an operator's routing work or mark their own address as
 * confirmed-geocoded.
 */
export const CustomerSelfAddressWriteSchema = z.object({
  city: z.string().trim().max(120).nullable().optional(),
  geographicZoneId: UuidSchema,
  label: RequiredTextSchema,
  locationUrl: z.url().max(2_000).nullable().optional(),
  primary: z.boolean().optional(),
  unit: z.string().trim().max(300).nullable().optional(),
  writtenAddress: z.string().trim().min(4).max(500),
});

export const CustomerSelfAddressUpdateSchema = CustomerSelfAddressWriteSchema.partial();

export const CustomerSelfServiceSchema = CustomerDetailSchema.omit({
  addresses: true,
  internalNotes: true,
}).extend({ addresses: z.array(CustomerSelfAddressSchema).optional() });

// One price per size for the whole week. The variety never changes the price (ADR-030).
export const MenuSizePriceInputSchema = z.object({
  currency: z.string().trim().length(3).default('ARS'),
  mealsPerUnit: z.number().int().min(1).max(20).default(5),
  sizeName: z.string().trim().min(1).max(40),
  unitPriceMinor: z.number().int().nonnegative(),
});

// "Precios por ubicación": editing just the price for a size on one already-distributed menu — a
// narrower, lighter-weight sibling of MenuCreateRequestSchema (no offerings/dishes/dates involved).
export const MenuPricesUpdateRequestSchema = z.object({
  prices: z
    .array(
      z.object({
        sizeName: z.string().trim().min(1).max(40),
        unitPriceMinor: z.number().int().nonnegative(),
      }),
    )
    .min(1)
    .max(20),
});

export const MenuOfferingInputSchema = z.object({
  // A composable variety has no fixed five dishes; the customer picks from the published universe
  // (every dish published this week for the same size), so it submits none of its own.
  composable: z.boolean().default(false),
  // Free text shown to the customer on the public menu for this variety, this week only — nothing
  // carries over between weeks, same as prices.
  description: z.string().trim().max(500).nullable().optional(),
  dishes: z.array(RequiredTextSchema).max(5),
  /** "KETO": la abreviatura de la variedad para la etiqueta de cocina. Vacía conserva la cargada. */
  familyAbbreviation: z.string().trim().max(16).nullable().optional(),
  familyName: RequiredTextSchema,
  // Deliberate per-variety exception; omitted means the size price applies.
  overridePriceMinor: z.number().int().nonnegative().optional(),
  sizeName: z.string().trim().min(1).max(40),
});

export const MenuCreateRequestSchema = z
  .object({
    alias: z.string().trim().min(1).max(80),
    closeAt: IsoDateTimeSchema,
    offerings: z.array(MenuOfferingInputSchema).min(1).max(100),
    openAt: IsoDateTimeSchema,
    partialKitchenCutoffAt: IsoDateTimeSchema,
    prices: z.array(MenuSizePriceInputSchema).min(1).max(20),
  })
  .refine(
    (value) =>
      new Date(value.openAt) < new Date(value.partialKitchenCutoffAt) &&
      new Date(value.partialKitchenCutoffAt) < new Date(value.closeAt),
    { message: 'Los horarios del ciclo deben estar en orden cronológico.' },
  )
  .refine(
    (value) => new Set(value.prices.map((price) => price.sizeName)).size === value.prices.length,
    { message: 'Cada tamaño puede tener un solo precio por semana.' },
  )
  .refine(
    (value) => {
      const priced = new Set(value.prices.map((price) => price.sizeName));
      return value.offerings.every((offering) => priced.has(offering.sizeName));
    },
    { message: 'Cada variedad debe usar un tamaño con precio definido.' },
  )
  .refine(
    (value) =>
      value.offerings.every((offering) =>
        offering.composable ? offering.dishes.length === 0 : offering.dishes.length === 5,
      ),
    {
      message:
        'Las variedades fijas necesitan exactamente cinco platos; el menú personalizado no define platos propios.',
    },
  )
  /*
   * Una variedad personalizada por semana, contada por FAMILIA y no por oferta.
   *
   * Una oferta es (familia, tamaño), así que contar ofertas limitaba a Intuitivo a un solo tamaño:
   * cargado en 250, el de 400 quedaba rechazado y no aparecía en el formulario de pedido, mientras
   * las demás variedades sí tenían los dos. El mensaje siempre habló de "un menú personalizado" —una
   * familia—, y la cuenta decía otra cosa. Por ADR-030 el precio depende del tamaño y no de la
   * variedad, así que Intuitivo tiene los mismos tamaños que el resto.
   */
  .refine(
    (value) =>
      new Set(
        value.offerings
          .filter((offering) => offering.composable)
          .map((offering) => offering.familyName.trim().toLowerCase()),
      ).size <= 1,
    { message: 'Solo puede haber una variedad personalizada (Intuitivo) por semana.' },
  )
  /*
   * Y que no se repita la misma variedad en el mismo tamaño. Antes lo impedía de rebote la regla
   * anterior para Intuitivo; ahora que cuenta familias, hace falta decirlo aparte — y vale para
   * todas, que nunca estuvo cubierto.
   */
  .refine(
    (value) =>
      new Set(
        value.offerings.map(
          (offering) =>
            `${offering.familyName.trim().toLowerCase()}::${offering.sizeName.trim().toLowerCase()}`,
        ),
      ).size === value.offerings.length,
    { message: 'Cada variedad puede aparecer una sola vez por tamaño.' },
  );

export const MenuOfferingSchema = z.object({
  composable: z.boolean(),
  currency: z.string(),
  description: z.string().nullable(),
  dishes: z.array(z.string()),
  familyAbbreviation: z.string().nullable(),
  familyName: z.string(),
  id: UuidSchema,
  mealsPerUnit: z.number().int(),
  priceOverridden: z.boolean(),
  sizeName: z.string(),
  unitPriceMinor: z.number().int(),
  variantName: z.string(),
});

const CycleDateFieldSchema = z.enum(['openAt', 'partialKitchenCutoffAt', 'closeAt']);

export const WeeklyMenuSchema = z.object({
  /*
   * Las fechas de la semana en la ciudad de este menú (2026-11-16): las propias de la ciudad o,
   * donde no tiene, las de la semana. Las de la semana van en `week`; `ownDates` dice cuáles de
   * esta ciudad difieren, y `sitesWithOwnDates` (sólo en la semana general) qué ciudades tienen
   * fechas propias.
   */
  cycle: z.object({
    alias: z.string(),
    closeAt: IsoDateTimeSchema,
    id: UuidSchema,
    openAt: IsoDateTimeSchema,
    ownDates: z.array(CycleDateFieldSchema).default([]),
    partialKitchenCutoffAt: IsoDateTimeSchema,
    sitesWithOwnDates: z.array(z.string()).default([]),
    /*
     * Cada cocina cierra en su momento (2026-12-17): `closedSites` son las ciudades que ya cerraron,
     * `status` el estado en la ciudad de este menú y `weekStatus` el de la semana entera.
     */
    closedSites: z.array(z.object({ id: UuidSchema, name: z.string() })).default([]),
    status: z.string(),
    weekStatus: z.string().optional(),
    week: z
      .object({
        closeAt: IsoDateTimeSchema,
        openAt: IsoDateTimeSchema,
        partialKitchenCutoffAt: IsoDateTimeSchema,
      })
      .optional(),
  }),
  id: UuidSchema,
  /*
   * Hasta cuántos platos admite un Intuitivo en la ciudad de este menú.
   *
   * Viaja con el menú y no en un endpoint aparte porque los dos formularios que arman un
   * Intuitivo —el del panel y el público— ya lo cargan. Un número que el selector no tuviera
   * dejaría elegir de más para que el servidor lo rechace después.
   */
  intuitivoMaxDishes: z.number().int().positive(),
  /*
   * La regla con la que se propone el precio de un Intuitivo de más platos.
   *
   * Viaja al navegador para que el formulario muestre el mismo número que va a cobrar el
   * servidor. Mostrar el precio del menú con siete platos elegidos es peor que no mostrar
   * nada: el total dice una cosa y el pedido sale con otra.
   */
  intuitivoPricing: z.object({
    extraDishMinor: z.number().int().nonnegative(),
    factorBasisPoints: z.number().int().positive(),
    mode: z.enum(['proporcional', 'coeficiente', 'monto_fijo']),
    roundingMinor: z.number().int().nonnegative(),
  }),
  offerings: z.array(MenuOfferingSchema),
  // Null means the global master revision.
  operatingSiteId: UuidSchema.nullable(),
  operatingSiteName: z.string().nullable(),
  publishedAt: IsoDateTimeSchema.nullable(),
  revision: z.number().int().positive(),
  sourceMenuId: UuidSchema.nullable(),
  status: z.string(),
});

export const MenuListResponseSchema = z.object({ items: z.array(WeeklyMenuSchema) });

// Distribution materialises a regional revision per operation; it never merges global and regional
// at order time (ADR-028).
export const MenuDistributeRequestSchema = z
  .object({
    confirmedReplace: z.boolean().default(false),
    mode: z.enum(['CREATE_MISSING', 'UPDATE_UNCUSTOMIZED', 'REPLACE']),
    operatingSiteIds: z.array(UuidSchema).min(1).max(50),
  })
  .refine((value) => value.mode !== 'REPLACE' || value.confirmedReplace, {
    message: 'Reemplazar personalizaciones regionales requiere confirmación explícita.',
  });

export const MenuDistributionResponseSchema = z.object({
  results: z.array(
    z.object({
      operatingSiteId: UuidSchema,
      outcome: z.enum([
        'CREATED',
        'REFRESHED',
        'REPLACED',
        'SKIPPED_EXISTING',
        'SKIPPED_PUBLISHED',
      ]),
      preservedCustomizations: z.number().int().nonnegative().optional(),
      weeklyMenuId: UuidSchema,
    }),
  ),
});

export const IdParamSchema = z.object({ id: UuidSchema });
export const CustomerRelationParamSchema = z.object({
  customerId: UuidSchema,
  relationId: UuidSchema,
});
export const CustomerAddressParamSchema = z.object({
  addressId: UuidSchema,
  customerId: UuidSchema,
});
export const AddressGeocodingParamSchema = z.object({
  addressId: UuidSchema,
  customerId: UuidSchema,
  requestId: UuidSchema,
});
export const CycleIdParamSchema = z.object({ cycleId: UuidSchema });

/**
 * Un plato elegido en un Intuitivo, con su menú (DISH_IDENTITY_AND_DEBTORS_PLAN.md): el "Lomo con
 * cebolla" de Keto y el de Anti-Age son dos platos distintos aunque se llamen igual.
 */
export const SelectedDishSchema = z.object({
  dishName: z.string().trim().min(1).max(300),
  familyName: z.string().trim().min(1).max(120),
});

/** De qué menú y en qué posición está un plato elegido. Null: no se sabe (pedidos viejos). */
export const DishSourceSchema = z
  .object({ familyName: z.string(), slot: z.number().int() })
  .nullable();

export const OrderItemInputSchema = z.object({
  offeringId: UuidSchema,
  quantityUnits: z.number().int().min(1).max(1_000),
  /** Del stock de un período anterior: el lote del que sale (STOCK_LOTS_PLAN.md). */
  stockLotId: UuidSchema.optional(),
  /*
   * Los platos elegidos de un Intuitivo.
   *
   * Era `.length(5)`, que clavaba la composición en cinco y además impedía repetir un plato. La
   * cantidad que vale la decide el servidor contra el tamaño del pedido (sin máximo desde el 2026-11-17).
   * Acá sólo se fija un techo duro, para que un cero de más no llegue a la base.
   */
  // Sin máximo de platos por menú (2026-11-17); el tope es sólo contra un envío desbocado.
  selectedDishNames: z.array(RequiredTextSchema).min(1).max(1_000).optional(),
  /**
   * Lo mismo con el menú de cada plato. Si viene, manda sobre `selectedDishNames`, que queda para
   * quien sólo tiene nombres (el importador, la IA): esos se ubican si el nombre está en un solo
   * menú, y si no, quedan sin origen.
   */
  selectedDishes: z.array(SelectedDishSchema).min(1).max(1_000).optional(),
});

/** Una parte de un pago dividido. La última no lleva monto: es lo que falta para el total. */
export const PaymentPartInputSchema = z.object({
  amountMinor: z.number().int().positive().optional(),
  method: z.string().trim().min(1).max(60),
});

export const OrderCreateRequestSchema = z.object({
  /**
   * Crear el pedido ya confirmado, en un paso.
   *
   * Todo pedido manual nacía como borrador y se confirmaba aparte: dos pasos para el caso común.
   * Pide `orders.confirm`, igual que confirmar después.
   */
  confirm: z.boolean().optional(),
  customerId: UuidSchema,
  deliveryAddressId: UuidSchema.optional(),
  /** La zona del domicilio nuevo, cuando la dirección escrita todavía no está en la ficha del cliente. */
  geographicZoneId: UuidSchema.optional(),
  deliveryAddress: z.string().trim().min(4).max(500),
  /** Piso, depto, timbre, barrio, detalles. No se busca en el mapa. */
  deliveryAddressLine2: z.string().trim().max(300).optional(),
  deliveryLocationUrl: z.url().max(2_000).optional(),
  deliveryDate: z.iso.date(),
  /**
   * La fecha la eligió una persona a mano ("Otra fecha"): se respeta tal cual, igual que al editar.
   * Sin esto, una fecha que no es día de reparto se corrige a la de siempre de la ciudad.
   */
  deliveryDateIsCustom: z.boolean().optional(),
  dietaryInstructions: z.array(RequiredTextSchema).max(20).default([]),
  items: z.array(OrderItemInputSchema).min(1).max(50),
  menuId: UuidSchema,
  notes: OptionalTextSchema,
  /** Texto libre que anota el operador: "martes", "9 a 12". No reemplaza la fecha de entrega. */
  deliveryDayText: z.string().trim().max(80).optional(),
  deliveryTimeSlot: z.string().trim().max(80).optional(),
  paymentExpectation: z.string().trim().min(1).max(80),
  /*
   * Pago dividido (2026-11-17): parte en efectivo, parte por transferencia. La última parte se
   * lleva lo que falta para el total, así que su monto no hace falta. Con partes, el medio del
   * pedido queda "Efectivo + Transferencia".
   */
  paymentParts: z.array(PaymentPartInputSchema).min(2).max(4).optional(),
  source: OrderSourceSchema.default('manual'),
});

export const PublicOrderCreateRequestSchema = OrderCreateRequestSchema.omit({
  customerId: true,
  // El pago dividido lo arregla el equipo, no el formulario público.
  paymentParts: true,
}).extend({
  customer: CustomerCreateRequestSchema,
  // Un pedido que entra por el sitio es "web", no "manual". Heredaba el default del esquema interno
  // y quedaba etiquetado como si lo hubiera cargado alguien a mano.
  source: OrderSourceSchema.default('web'),
  // The visitor chooses the operation explicitly (ADR-031).
  operatingSiteSlug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});

export const PublicOperatingSiteListResponseSchema = z.object({
  items: z.array(
    z.object({
      displayName: z.string(),
      slug: z.string(),
    }),
  ),
});

export const OrderTransitionRequestSchema = z.object({
  // Only meaningful when cancelling; ignored otherwise, and cleared by the service on any move
  // away from CANCELLED so a reinstated order stops claiming a reason that no longer applies.
  cancellationNotes: z.string().trim().max(500).optional(),
  cancellationReasonId: UuidSchema.optional(),
  confirmedReversal: z.boolean().default(false),
  reason: z.string().trim().min(1).max(500).optional(),
  status: OrderStatusSchema,
  /** Al cancelar algo ya cocinado: sus viandas pasan al stock para venderse (2026-10-25). */
  toStock: z.boolean().optional(),
});

export const CancellationReasonSchema = z.object({
  active: z.boolean(),
  code: z.string(),
  countsAsFailedDelivery: z.boolean(),
  displayName: z.string(),
  id: UuidSchema,
  sortOrder: z.number().int(),
});

export const CancellationReasonListResponseSchema = z.object({
  items: z.array(CancellationReasonSchema),
});

export const CancellationReasonsUpdateRequestSchema = z.object({
  reasons: z
    .array(
      z.object({
        active: z.boolean().default(true),
        code: z
          .string()
          .trim()
          .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$/),
        countsAsFailedDelivery: z.boolean().default(false),
        displayName: z.string().trim().min(1).max(120),
      }),
    )
    .max(40),
});

/**
 * Pasar varios pedidos a listo de una.
 *
 * Ids explícitos y no un filtro: el servidor transiciona exactamente lo que el operador tenía a la
 * vista, en vez de volver a resolver una condición que podría barrer más de lo que se vio.
 */
/**
 * Cerrar o reabrir un período.
 *
 * Cerrar es decir "esta semana terminó": sus pedidos dejan de poder editarse y deja de ofrecerse
 * como el período actual. Se hace a mano; reabrir existe porque si se cerró de más tiene que haber
 * vuelta atrás.
 */
export const CycleClosedRequestSchema = z.object({
  closed: z.boolean(),
});

export const CycleClosedResponseSchema = z.object({
  alias: z.string(),
  id: UuidSchema,
  status: z.string(),
  /** Lo que sobró y pasó solo al stock de períodos anteriores (STOCK_LOTS_PLAN.md). */
  stockLots: z
    .array(
      z.object({
        familyName: z.string(),
        operatingSiteName: z.string(),
        quantityUnits: z.number().int(),
        variantName: z.string(),
      }),
    )
    .default([]),
});

/** Un lote de stock de un período anterior, con lo vendido, lo dado de baja y lo que queda. */
export const StockLotSchema = z.object({
  available: z.number().int(),
  createdAt: IsoDateTimeSchema,
  cycleAlias: z.string(),
  /** Los platos de un Intuitivo cancelado que pasó a stock; vacío en una variedad fija. */
  dishes: z
    .array(
      z.object({
        dishName: z.string(),
        familyName: z.string().nullable(),
        slot: z.number().int().nullable(),
      }),
    )
    .default([]),
  expired: z.boolean(),
  expiresAt: IsoDateTimeSchema,
  familyName: z.string(),
  id: UuidSchema,
  notes: z.string().nullable(),
  operatingSiteId: UuidSchema,
  operatingSiteName: z.string(),
  quantityUnits: z.number().int(),
  salesCycleId: UuidSchema,
  soldUnits: z.number().int(),
  variantName: z.string(),
  writtenOffUnits: z.number().int(),
});

export const StockLotListResponseSchema = z.object({ items: z.array(StockLotSchema) });

/** Corregir un lote: la cantidad, dar de baja lo que queda o pasarlo a otra ciudad. */
/**
 * Cargar a mano un Intuitivo de un período anterior al stock (2026-10-27): para lo que se cocinó y
 * quedó sin pasar por un pedido cancelado. Platos del menú de ese período; el nombre es el que se
 * ve en el stock.
 */
export const StockLotCreateRequestSchema = z.object({
  dishes: z
    .array(
      z.object({
        dishName: z.string().trim().min(1).max(200),
        familyName: z.string().trim().min(1).max(120).nullable(),
        slot: z.number().int().min(1).max(20).nullable(),
      }),
    )
    .min(1)
    .max(20),
  name: z.string().trim().min(1).max(80),
  operatingSiteId: UuidSchema,
  quantityUnits: z.number().int().min(1).max(100),
  salesCycleId: UuidSchema,
  variantName: z.string().trim().min(1).max(80),
});

export const StockLotUpdateRequestSchema = z.object({
  operatingSiteId: UuidSchema.optional(),
  quantityUnits: z.number().int().min(0).max(10_000).optional(),
  writeOffRemaining: z.boolean().optional(),
});

/** Un tilde, nada más: quién y cuándo los pone el servidor. */
export const OrderPaidRequestSchema = z.object({
  paid: z.boolean(),
  // Una parte de un pago dividido (2026-11-17), por su posición. Sin parte, todo el pedido.
  part: z.number().int().min(0).max(3).optional(),
});

// "NUEVO" del cliente en el período del pedido (2026-11-01): se marca en todos sus pedidos de ese período.
export const OrderNewRequestSchema = z.object({ isNew: z.boolean() });
export const OrderNewResponseSchema = z.object({
  isNew: z.boolean(),
  orderIds: z.array(UuidSchema),
});

export const OrderUpdateRequestSchema = z
  .object({
    /** Cambiar cliente: el pedido pasa a otro cliente de la misma ciudad, con su domicilio. */
    customerId: UuidSchema.optional(),
    deliveryAddress: z.string().trim().min(4).max(500).optional(),
    deliveryAddressLine2: z.string().trim().max(300).nullable().optional(),
    deliveryAddressId: UuidSchema.nullable().optional(),
    deliveryDate: z.iso.date().optional(),
    deliveryLocationUrl: z.url().max(2_000).nullable().optional(),
    dietaryInstructions: z.array(RequiredTextSchema).max(20).optional(),
    items: z.array(OrderItemInputSchema).min(1).max(50).optional(),
    notes: z.string().trim().max(500).nullable().optional(),
    deliveryDayText: z.string().trim().max(80).nullable().optional(),
    deliveryTimeSlot: z.string().trim().max(80).nullable().optional(),
    paymentExpectation: z.string().trim().min(1).max(80).optional(),
    // Pago dividido (2026-11-17): las partes, o null para volver a un solo medio.
    paymentParts: z.array(PaymentPartInputSchema).min(2).max(4).nullable().optional(),
    /*
     * Opcional a propósito.
     *
     * Pedirlo obligatorio no producía mejores motivos, producía "cambio" y "correccion": lo que
     * hacía era frenar la edición del pedido, que es lo que de verdad hay que poder hacer. La
     * revisión se guarda igual, con quién y qué cambió; el motivo suma cuando alguien lo escribe.
     */
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .refine((value) => Object.keys(value).some((key) => key !== 'reason'), {
    message: 'No hay cambios para aplicar.',
  });

export const OrderSchema = z.object({
  createdAt: IsoDateTimeSchema,
  currency: z.string(),
  customer: z.object({
    displayName: z.string(),
    email: z.string().nullable(),
    id: UuidSchema,
    /** "NUEVO": primera compra (o marcado a mano en su ficha). */
    isNew: z.boolean().default(false),
    phone: z.string().nullable(),
    whatsapp: z.string().nullable(),
  }),
  deliveryAddress: z.string(),
  deliveryAddressLine2: z.string().nullable(),
  deliveryAddressId: UuidSchema.nullable(),
  deliveryDate: z.iso.date(),
  // Coordenadas de la dirección de entrega, cuando está geocodificada: con esto la ficha puede
  // mostrar el mapa sin una segunda consulta a la dirección del cliente.
  deliveryLatitude: z.number().nullable(),
  deliveryLocationUrl: z.string().nullable(),
  deliveryLongitude: z.number().nullable(),
  deliveryZone: z.string().nullable(),
  /** La ciudad de la operación: la que decide numeración, menú y precios. */
  operatingSiteName: z.string().nullable(),
  operatingSiteId: UuidSchema.nullable().default(null),
  dietaryInstructions: z.array(z.string()),
  id: UuidSchema,
  items: z.array(
    z.object({
      dishSelections: z.array(z.string()),
      // El menú de cada plato elegido, en el mismo orden que `dishSelections`.
      dishSources: z.array(DishSourceSchema).default([]),
      id: UuidSchema,
      // Del stock de un período anterior: de cuál.
      stockLot: z
        .object({
          cycleAlias: z.string(),
          id: UuidSchema,
          /** Lleva etiqueta con el nombre de quien la compra (2026-11-28). */
          nameLabel: z.boolean().default(true),
        })
        .nullable()
        .optional(),
      // Null cuando la oferta del menú se borró: el ítem conserva sus snapshots de nombre y precio,
      // pero deja de saber contra qué variedad del menú se cargó.
      offeringId: UuidSchema.nullable(),
      productName: z.string(),
      quantityUnits: z.number().int(),
      totalMinor: z.number().int(),
      unitPriceMinor: z.number().int(),
      variantName: z.string(),
    }),
  ),
  menuId: UuidSchema,
  notes: z.string().nullable(),
  deliveryDayText: z.string().nullable(),
  deliveryTimeSlot: z.string().nullable(),
  // Cuándo se tildó como cobrado. Null = todavía no.
  paidAt: IsoDateTimeSchema.nullable(),
  paymentExpectation: z.string(),
  /**
   * Pago dividido (2026-11-17): cada parte con su tilde. Vacío: un solo medio. Con partes, `paidAt`
   * se llena recién cuando están cobradas todas.
   */
  paymentParts: z
    .array(
      z.object({
        amountMinor: z.number().int(),
        method: z.string(),
        paidAt: IsoDateTimeSchema.nullable(),
        position: z.number().int(),
      }),
    )
    .default([]),
  publicNumber: z.string(),
  source: OrderSourceSchema,
  status: OrderStatusSchema,
  /** Sus tags y los de su cliente que valen en su ciudad (2026-11-28). */
  tags: z.array(AppliedTagSchema).default([]),
  totalMinor: z.number().int(),
  updatedAt: IsoDateTimeSchema,
});

export const PublicOrderTrackRequestSchema = z.object({
  contact: z.string().trim().min(3).max(200),
  publicNumber: z.string().trim().min(1).max(40),
});

export const PublicOrderTrackResponseSchema = z.object({
  currency: z.string(),
  deliveryAddress: z.string(),
  deliveryDate: z.iso.date(),
  history: z.array(z.object({ at: IsoDateTimeSchema, status: OrderStatusSchema })),
  items: z.array(
    z.object({
      productName: z.string(),
      quantityUnits: z.number().int(),
      variantName: z.string(),
    }),
  ),
  notes: z.string().nullable(),
  publicNumber: z.string(),
  status: OrderStatusSchema,
  totalMinor: z.number().int(),
});

export const OrderListResponseSchema = z.object({ items: z.array(OrderSchema) });

export const OrderListQuerySchema = z
  .object({
    cursor: UuidSchema.optional(),
    customerId: UuidSchema.optional(),
    cycleId: UuidSchema.optional(),
    from: z.iso.datetime({ offset: true }).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(30),
    search: z.string().trim().max(100).optional(),
    /*
     * El orden de las páginas (2026-12-04). "delivery": por fecha de entrega, de la más temprana a
     * la más tardía, como la lista agrupada por día. Paginar por carga y agrupar por entrega hacía
     * que "Cargar más" trajera un día anterior y lo pusiera arriba de todo.
     */
    sort: z.enum(['created', 'delivery']).optional(),
    status: OrderStatusSchema.optional(),
    /*
     * Varios estados a la vez, separados por coma.
     *
     * "Pendientes de acción" son tres estados (borrador, confirmado y listo), y filtrarlos en el
     * navegador rompe el paginado: la página siguiente puede venir entera de entregados y la
     * pantalla se queda sin filas que mostrar aunque haya trabajo esperando.
     */
    statuses: z
      .string()
      .trim()
      .transform((value) =>
        value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      )
      .pipe(z.array(OrderStatusSchema).min(1).max(6))
      .optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    zone: z.string().trim().max(120).optional(),
  })
  .refine((value) => !value.from || !value.to || new Date(value.from) <= new Date(value.to), {
    message: 'El rango de fechas no es válido.',
  });

export const OrderPageResponseSchema = z.object({
  items: z.array(OrderSchema),
  nextCursor: UuidSchema.nullable(),
  /**
   * Los totales de todo lo filtrado, no de la página (2026-10-28). Sólo en la primera página. El
   * dinero va sin cancelados ni stock, igual que el informe del período.
   */
  summary: z
    .object({
      orderCount: z.number().int(),
      paidCount: z.number().int(),
      totalMinor: z.number().int(),
      units: z.number().int(),
    })
    .nullable()
    .optional(),
});

const KitchenSheetOrderSchema = z.object({
  customerName: z.string(),
  lines: z.array(z.string()),
  orderId: UuidSchema,
  publicNumber: z.string(),
});

/** Las planillas de cocina que salieron y qué cambió desde la última (2026-10-28). */
export const KitchenSheetListResponseSchema = z.object({
  changes: z
    .object({
      added: z.array(KitchenSheetOrderSchema),
      changed: z.array(KitchenSheetOrderSchema.extend({ before: z.array(z.string()) })),
      removed: z.array(
        KitchenSheetOrderSchema.extend({
          cancelledToStock: z.boolean(),
          status: z.string().nullable(),
        }),
      ),
      since: z.object({
        actorName: z.string().nullable(),
        createdAt: IsoDateTimeSchema,
        id: UuidSchema,
      }),
    })
    .nullable(),
  items: z.array(
    z.object({
      actorName: z.string().nullable(),
      createdAt: IsoDateTimeSchema,
      format: z.string(),
      id: UuidSchema,
      orderCount: z.number().int(),
    }),
  ),
});

/** Si un pedido ya salió en una planilla de cocina y si pasó al stock al cancelarse. */
export const OrderKitchenStatusResponseSchema = z.object({
  cancelledToStock: z.boolean(),
  sentToKitchenAt: IsoDateTimeSchema.nullable(),
  status: z.string(),
});

export const OrderRevisionSchema = z.object({
  /** El nombre de quien editó; null si ya no existe el usuario. */
  actorDisplayName: z.string().nullable(),
  actorUserId: UuidSchema.nullable(),
  createdAt: IsoDateTimeSchema,
  id: UuidSchema,
  reason: z.string(),
  revision: z.number().int().positive(),
  snapshot: OrderSchema,
});

export const OrderRevisionListResponseSchema = z.object({ items: z.array(OrderRevisionSchema) });

export const OrderStatusHistoryEntrySchema = z.object({
  /**
   * El nombre de quien hizo el cambio.
   *
   * Null cuando no hubo un usuario —un pedido de la web, una entrega confirmada con el enlace
   * del repartidor— y también cuando el usuario ya no existe: lo que los distingue es
   * `actorUserId`, que en el segundo caso sigue estando.
   */
  actorDisplayName: z.string().nullable(),
  actorUserId: UuidSchema.nullable(),
  createdAt: IsoDateTimeSchema,
  fromStatus: OrderStatusSchema.nullable(),
  id: UuidSchema,
  reason: z.string().nullable(),
  toStatus: OrderStatusSchema,
});

export const OrderStatusHistoryResponseSchema = z.object({
  items: z.array(OrderStatusHistoryEntrySchema),
});

export const MessageTemplateUpsertRequestSchema = z.object({
  actionKey: ConfigurableKeySchema.nullable().optional(),
  active: z.boolean().default(true),
  body: z.string().trim().min(1).max(5_000),
  channel: ConfigurableKeySchema.default('whatsapp'),
  displayName: RequiredTextSchema,
  key: ConfigurableKeySchema,
  scopeReferenceId: z.string().trim().max(200).nullable().optional(),
  scopeType: ConfigurableKeySchema.default('global'),
  variables: z.array(ConfigurableKeySchema).max(50).default([]),
});

export const MessageTemplateSchema = MessageTemplateUpsertRequestSchema.extend({
  createdAt: IsoDateTimeSchema,
  id: UuidSchema,
  updatedAt: IsoDateTimeSchema,
});

export const MessageTemplateListResponseSchema = z.object({
  items: z.array(MessageTemplateSchema),
});

export const KitchenSummaryResponseSchema = z.object({
  /** Cuándo se congeló: un período cerrado muestra la planilla tal como quedó al cerrarlo. */
  frozenAt: IsoDateTimeSchema.nullable().default(null),
  base: z.array(
    z.object({
      exceptions: z.array(
        z.object({
          customerDisplayName: z.string(),
          dietaryInstructions: z.array(z.string()),
          orderPublicNumber: z.string(),
          quantityUnits: z.number().int(),
        }),
      ),
      familyName: z.string(),
      // Pedidos distintos que aportan a este renglón: ocho unidades pueden ser ocho pedidos de una
      // o dos de cuatro, y eso cambia cuántos paquetes se arman.
      orderCount: z.number().int(),
      quantityUnits: z.number().int(),
      variantName: z.string(),
    }),
  ),
  custom: z.array(
    z.object({
      customerDisplayName: z.string(),
      dietaryInstructions: z.array(z.string()),
      dishSelections: z.array(z.string()),
      dishSources: z.array(DishSourceSchema).default([]),
      familyName: z.string(),
      // Para llevar a la ficha del pedido, por ejemplo a corregir un plato sin menú de origen.
      orderId: UuidSchema.optional(),
      orderPublicNumber: z.string(),
      quantityUnits: z.number().int(),
      sequence: z.number().int(),
      variantName: z.string(),
    }),
  ),
  cycle: z.object({ alias: z.string(), id: UuidSchema }),
  /** Las variedades en el orden del menú: la planilla de cocina va en ese orden. */
  familyOrder: z.array(z.string()).default([]),
  // Los platos de todos los Intuitivos, sumados: es la pregunta que cocina se hace antes de comprar.
  dishTally: z.array(
    z.object({
      dishName: z.string(),
      familyName: z.string().nullable().default(null),
      portions: z.number().int(),
    }),
  ),
  generatedAt: IsoDateTimeSchema,
  /**
   * El stock para la venta del período (STOCK_PLAN.md): también se cocina, pero va aparte de lo
   * pedido para que se vea de dónde sale cada número. No suma a `totalUnits` ni a `totalOrders`,
   * que son de pedidos. Vacío en el resumen de un reparto: el stock no tiene reparto.
   */
  stock: z
    .array(
      z.object({
        familyName: z.string(),
        quantityUnits: z.number().int(),
        variantName: z.string(),
      }),
    )
    .default([]),
  /**
   * Los pedidos con un tag que sale en la planilla de producción (2026-11-28): una lista por tag,
   * porque la planilla suma por variedad y un "Sin semillas" se perdería en el total. `checkColumn`:
   * el tag pide una columna con ☐ para marcar.
   */
  tagged: z
    .array(
      z.object({
        checkColumn: z.boolean(),
        name: z.string(),
        orders: z.array(
          z.object({
            customerDisplayName: z.string(),
            items: z.string(),
            orderPublicNumber: z.string(),
          }),
        ),
      }),
    )
    .default([]),
  /**
   * Las viandas del stock de otro período vendidas en éste, con etiqueta con el nombre de quien
   * las compra (2026-11-30): en Cocina van con los Especiales, como un Intuitivo, porque se arman
   * distinto a las demás. Ya están cocinadas: no suman a `totalUnits` ni a los platos.
   */
  namedStock: z
    .array(
      z.object({
        customerDisplayName: z.string(),
        dietaryInstructions: z.array(z.string()).default([]),
        familyName: z.string(),
        orderId: UuidSchema.optional(),
        orderPublicNumber: z.string(),
        quantityUnits: z.number().int(),
        /** El período en que se cocinó ("Noviembre 4"). */
        stockLabel: z.string(),
        variantName: z.string(),
      }),
    )
    .default([]),
  totalOrders: z.number().int(),
  totalUnits: z.number().int(),
});

// One entry per physical unit (a line's quantityUnits expands into that many identical entries),
// never one entry per order line — that's the "una etiqueta por unidad física" decision.
// customerDisplayName is set only for composable (Intuitivo) units; a fixed variety's label never
// carries a name, per the "solo nombre + variedad/tamaño" decision.
export const LabelSchema = z.object({
  composable: z.boolean(),
  customerDisplayName: z.string(),
  /**
   * El plato que acompaña esta etiqueta, cuando se imprime una por plato.
   *
   * `null` en el modo normal, donde la etiqueta es de la vianda entera. Los tres campos de plato
   * viajan juntos: sin `dishIndex` y `dishTotal`, cinco etiquetas iguales salvo el nombre del plato
   * no dicen si están las cinco.
   */
  dishIndex: z.number().int(),
  dishName: z.string().nullable(),
  dishTotal: z.number().int(),
  /** Los platos de la vianda (los del menú, o los que eligió el cliente en una Intuitivo). */
  dishes: z.array(z.string()).default([]),
  deliveryDate: z.iso.date(),
  deliveryZone: z.string().nullable(),
  dietaryInstructions: z.array(z.string()),
  familyName: z.string(),
  orderPublicNumber: z.string(),
  /** Una vianda del stock con el nombre de quien la compra: de qué período es (2026-11-28). */
  stockLabel: z.string().nullable().default(null),
  unitIndex: z.number().int(),
  unitTotal: z.number().int(),
  variantName: z.string(),
});

export const LabelListResponseSchema = z.object({ items: z.array(LabelSchema) });

/** Las tipografías que la etiqueta puede usar. Se resuelven a un `font-family` en el HTML de
 * impresión: son familias de sistema, así que no dependen de descargar nada al imprimir. */
/*
 * Las tipografías de la etiqueta.
 *
 * Todas se resuelven a familias que el sistema ya tiene: la hoja se imprime sin depender de bajar
 * una fuente, que en una cocina sin buena conexión es la diferencia entre imprimir y no imprimir.
 * Cada valor es una intención ("manuscrita", "titular") y no una fuente concreta, así que la lista
 * de respaldo puede cambiar sin migrar nada.
 */
export const LabelFontSchema = z.enum([
  'system',
  'serif',
  'mono',
  'rounded',
  'condensed',
  'humanist',
  'grotesque',
  'clasica',
  'elegante',
  'manuscrita',
  'titular',
  'maquina',
]);

/**
 * Todo lo que una etiqueta puede mostrar.
 *
 * `cliente` no está en la lista a propósito: va siempre y no se puede apagar. Una etiqueta sin
 * nombre no dice de quién es la vianda, que es lo único que hace falta para repartirla.
 */
// El catálogo es el del paquete de etiquetas: la base, la API y la pantalla leen el mismo.
export const LabelFieldSchema = z.enum(LABEL_FIELDS);
export const LabelLayoutSchema = z.enum(LABEL_LAYOUTS);

export const NamePositionSchema = z.enum(NAME_POSITIONS);

export const LabelAlignmentSchema = z.enum(['center', 'left']);

/*
 * La hoja, en milímetros.
 *
 * Era A4 fija, escrita en el generador de la impresión. Se guarda porque de la hoja sale el tamaño
 * real de cada etiqueta —hoja menos márgenes, dividido por la grilla—, y ese tamaño es lo que hay
 * que ver antes de mandar a imprimir cien.
 */
export const LabelSheetSchema = z.object({
  labelGapMm: z.number().int().min(0).max(20),
  sheetHeightMm: z.number().int().min(80).max(600),
  sheetMarginMm: z.number().int().min(0).max(40),
  sheetWidthMm: z.number().int().min(80).max(420),
});

export const LabelSettingsSchema = z.object({
  alignment: LabelAlignmentSchema,
  backgroundImageUrl: z.string().nullable(),
  fields: z.array(LabelFieldSchema),
  /** Una etiqueta por plato en vez de una por vianda. */
  onePerDish: z.boolean(),
  /** Una frase propia para el campo "Frase", la misma en todas las etiquetas. */
  customPhrase: z.string().max(120).nullable(),
  layout: LabelLayoutSchema,
  /** El logo de Verdeo arriba y centrado, con su alto y el espacio que deja debajo (mm). */
  logoHeightMm: z.number().int().min(3).max(40),
  logoPaddingBottomMm: z.number().int().min(0).max(20),
  showLogo: z.boolean(),
  /** Marcas de recorte en las esquinas de cada etiqueta, fuera de ella. */
  showCutLines: z.boolean(),
  fontFamily: LabelFontSchema,
  fontScale: z.number().int().min(60).max(200),
  /*
   * Qué tanto nombre lleva la etiqueta.
   *
   * `hideSurname` deja el nombre de pila y las iniciales. `nameOnlyForComposable` saca el nombre
   * de todas menos las Intuitivo, que son las únicas donde hace falta: una vianda estándar se
   * identifica por variedad y tamaño, pero dos Intuitivo del mismo tamaño son platos distintos.
   */
  hideSurname: z.boolean(),
  id: UuidSchema.nullable(),
  labelGapMm: z.number().int().min(0).max(20),
  nameOnlyForComposable: z.boolean(),
  labelsPerPage: z.number().int().min(1).max(24),
  sheetHeightMm: z.number().int().min(80).max(600),
  sheetMarginMm: z.number().int().min(0).max(40),
  sheetWidthMm: z.number().int().min(80).max(420),
  showBorders: z.boolean(),
  kitchenMode: z.boolean(),
  showSize: z.boolean(),
  intuitivoCustomerName: z.boolean(),
  updatedAt: IsoDateTimeSchema.nullable(),
  updatedByUserId: UuidSchema.nullable(),
  uppercaseName: z.boolean(),
  showCustomerName: z.boolean(),
  nameScale: z.number().int().min(50).max(200),
  namePosition: NamePositionSchema,
  /** La fecha de elaboración por defecto: ese día de la semana del período (0 domingo … 6). */
  productionWeekday: z.number().int().min(0).max(6),
  /** Semanas que se corre ese día: de una antes a cuatro después. */
  productionWeekOffset: z.number().int().min(-1).max(4),
});

export const LabelSettingsUpdateRequestSchema = z.object({
  alignment: LabelAlignmentSchema.optional(),
  backgroundImageUrl: z.string().url().nullable().optional(),
  customPhrase: z.string().trim().max(120).nullable().optional(),
  fields: z.array(LabelFieldSchema).max(LABEL_FIELDS.length).optional(),
  layout: LabelLayoutSchema.optional(),
  logoHeightMm: z.number().int().min(3).max(40).optional(),
  logoPaddingBottomMm: z.number().int().min(0).max(20).optional(),
  showCutLines: z.boolean().optional(),
  onePerDish: z.boolean().optional(),
  kitchenMode: z.boolean().optional(),
  showSize: z.boolean().optional(),
  intuitivoCustomerName: z.boolean().optional(),
  showLogo: z.boolean().optional(),
  fontFamily: LabelFontSchema.optional(),
  fontScale: z.number().int().min(60).max(200).optional(),
  hideSurname: z.boolean().optional(),
  labelGapMm: z.number().int().min(0).max(20).optional(),
  nameOnlyForComposable: z.boolean().optional(),
  labelsPerPage: z.number().int().min(1).max(24),
  sheetHeightMm: z.number().int().min(80).max(600).optional(),
  sheetMarginMm: z.number().int().min(0).max(40).optional(),
  sheetWidthMm: z.number().int().min(80).max(420).optional(),
  showBorders: z.boolean().optional(),
  uppercaseName: z.boolean().optional(),
  showCustomerName: z.boolean().optional(),
  nameScale: z.number().int().min(50).max(200).optional(),
  namePosition: NamePositionSchema.optional(),
  productionWeekday: z.number().int().min(0).max(6).optional(),
  productionWeekOffset: z.number().int().min(-1).max(4).optional(),
});

export const ProductionActualEntrySchema = z.object({
  familyName: z.string().trim().min(1).max(120),
  quantityUnits: z.number().int().nonnegative(),
  variantName: z.string().trim().min(1).max(40),
});

export const ProductionActualSchema = z.object({
  familyName: z.string(),
  quantityUnits: z.number().int(),
  reportedAt: IsoDateTimeSchema,
  reportedByUserId: UuidSchema.nullable(),
  variantName: z.string(),
});

export const ProductionReportRequestSchema = z.object({
  entries: z.array(ProductionActualEntrySchema).min(1).max(200),
});

export const ProductionActualListResponseSchema = z.object({
  items: z.array(ProductionActualSchema),
});

/** Una variedad y tamaño de stock para la venta (STOCK_PLAN.md). Con cero se saca. */
export const ProductionStockEntrySchema = ProductionActualEntrySchema;

export const ProductionStockRequestSchema = z.object({
  // Reemplaza el stock entero del período: una lista vacía lo borra.
  entries: z.array(ProductionStockEntrySchema).max(200),
});

export const ProductionStockSchema = z.object({
  familyName: z.string(),
  notes: z.string().nullable(),
  quantityUnits: z.number().int(),
  updatedAt: IsoDateTimeSchema,
  variantName: z.string(),
});

export const ProductionStockListResponseSchema = z.object({
  items: z.array(ProductionStockSchema),
});

/** Etiquetas 2.0: las ya impresas del período, y una tanda que se imprimió. */
export const PrintedLabelsResponseSchema = z.object({
  items: z.array(
    z.object({
      key: z.string(),
      kind: z.string(),
      lastPrintedAt: IsoDateTimeSchema,
      printCount: z.number().int(),
    }),
  ),
});

export const PrintedLabelsRequestSchema = z.object({
  labels: z
    .array(z.object({ key: z.string().min(1).max(300), kind: z.enum(['menu', 'plato']) }))
    .min(1)
    .max(2_000),
});

/** El sobrante de períodos anteriores a la venta en éste. */
export const ProductionSnapshotKindSchema = z.enum(['partial', 'final']);

export const ProductionSnapshotRequestSchema = z.object({
  kind: ProductionSnapshotKindSchema,
});

const ProductionDeltaLineSchema = z.object({
  deltaUnits: z.number().int(),
  familyName: z.string(),
  quantityUnits: z.number().int(),
  variantName: z.string(),
});

export const ProductionSnapshotSchema = z.object({
  generatedAt: IsoDateTimeSchema,
  generatedByUserId: UuidSchema.nullable(),
  id: UuidSchema,
  kind: ProductionSnapshotKindSchema,
  payload: z.object({
    actuals: z.array(ProductionActualSchema),
    base: KitchenSummaryResponseSchema.shape.base,
    custom: KitchenSummaryResponseSchema.shape.custom,
    cycle: KitchenSummaryResponseSchema.shape.cycle,
    delta: z.array(ProductionDeltaLineSchema).nullable(),
    dishTally: KitchenSummaryResponseSchema.shape.dishTally,
    totalOrders: z.number().int(),
    totalUnits: z.number().int(),
  }),
  salesCycleId: UuidSchema,
});

export const ProductionSnapshotListResponseSchema = z.object({
  items: z.array(ProductionSnapshotSchema),
});

export const SurplusItemSchema = z.object({
  bajaMerma: z.number().int(),
  demandaConfirmada: z.number().int(),
  disponible: z.number().int(),
  excedenteEfectivo: z.number().int(),
  familyName: z.string(),
  produccionPlanificada: z.number().int(),
  produccionReal: z.number().int().nullable(),
  // El stock para la venta del período, que ya está sumado en `produccionPlanificada`.
  stockPlanificado: z.number().int().default(0),
  // El sobrante de un período anterior, ya sumado en lo que se puede vender.
  sobrante: z.number().int().default(0),
  variantName: z.string(),
  vendidoOportunidad: z.number().int(),
});

export const SurplusReportResponseSchema = z.object({
  coefficientPercent: z.number(),
  cycle: z.object({ alias: z.string(), id: UuidSchema }),
  generatedAt: IsoDateTimeSchema,
  items: z.array(SurplusItemSchema),
});

export const SurplusConfigSchema = z.object({
  // A postgres numeric column round-trips as a string; coerced here so the API always answers with
  // a number regardless of whether the value came straight from the DB row or was computed in JS.
  coefficientPercent: z.coerce.number(),
});

export const SurplusConfigUpdateRequestSchema = z.object({
  coefficientPercent: z.number().min(0).max(100),
});

export const MenuCatalogSettingsSchema = z.object({
  /*
   * Si el formulario de pedidos pide indicaciones alimentarias. Apagado por defecto: se pidió
   * sacarlas. Apagarlo saca el campo de los formularios, no el dato de los pedidos que ya las
   * tienen — esos las siguen mostrando.
   */
  dietaryInstructionsEnabled: z.boolean(),
  intuitivoEnabled: z.boolean(),
  intuitivoExtraDishMinor: z.number().int().nonnegative(),
  intuitivoMaxDishes: z.number().int().min(1).max(50),
  intuitivoPricingMode: z.enum(['proporcional', 'coeficiente', 'monto_fijo']),
  /** En diezmilésimos: 10000 es ×1, 9500 es ×0,95. */
  intuitivoPricingFactorBp: z.number().int().positive(),
  intuitivoRoundingMinor: z.number().int().nonnegative(),
  operatingSiteId: UuidSchema,
  operatingSiteName: z.string(),
});

export const MenuCatalogSettingsListResponseSchema = z.object({
  items: z.array(MenuCatalogSettingsSchema),
});

/** Se manda sólo lo que cambió: la pantalla toca un tilde por vez. */
export const MenuCatalogSettingsUpdateRequestSchema = z
  .object({
    dietaryInstructionsEnabled: z.boolean().optional(),
    intuitivoEnabled: z.boolean().optional(),
    intuitivoExtraDishMinor: z.number().int().nonnegative().max(100_000_000).optional(),
    intuitivoMaxDishes: z.number().int().min(1).max(50).optional(),
    intuitivoPricingMode: z.enum(['proporcional', 'coeficiente', 'monto_fijo']).optional(),
    intuitivoPricingFactorBp: z.number().int().positive().max(100_000).optional(),
    intuitivoRoundingMinor: z.number().int().nonnegative().max(100_000_000).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'No hay cambios para aplicar.' });

export const SurplusWriteoffEntrySchema = z.object({
  familyName: z.string().trim().min(1).max(120),
  quantityUnits: z.number().int().positive(),
  reason: z.string().trim().min(1).max(300),
  variantName: z.string().trim().min(1).max(40),
});

export const SurplusWriteoffRequestSchema = z.object({
  entries: z.array(SurplusWriteoffEntrySchema).min(1).max(200),
});

export type CustomerCreateRequest = z.infer<typeof CustomerCreateRequestSchema>;
export type CustomerImportRequest = z.infer<typeof CustomerImportRequestSchema>;
export type CustomerImportRow = z.infer<typeof CustomerImportRowSchema>;
export type CustomerImportPreviewResponse = z.infer<typeof CustomerImportPreviewResponseSchema>;
export type CustomerImportResponse = z.infer<typeof CustomerImportResponseSchema>;
export type CustomerUpdateRequest = z.infer<typeof CustomerUpdateRequestSchema>;
export type CustomerIdentityCreateRequest = z.infer<typeof CustomerIdentityCreateRequestSchema>;
export type CustomerIdentityUpdateRequest = z.infer<typeof CustomerIdentityUpdateRequestSchema>;
export type CustomerAddressCreateRequest = z.infer<typeof CustomerAddressCreateRequestSchema>;
export type CustomerAddressUpdateRequest = z.infer<typeof CustomerAddressUpdateRequestSchema>;
export type AddressGeocodingCreateRequest = z.infer<typeof AddressGeocodingCreateRequestSchema>;
export type AddressGeocodingConfirmRequest = z.infer<typeof AddressGeocodingConfirmRequestSchema>;
export type AddressGeocodingRejectRequest = z.infer<typeof AddressGeocodingRejectRequestSchema>;
export type CustomerPreferenceCreateRequest = z.infer<typeof CustomerPreferenceCreateRequestSchema>;
export type CustomerPreferenceUpdateRequest = z.infer<typeof CustomerPreferenceUpdateRequestSchema>;
export type CustomerRestrictionCreateRequest = z.infer<
  typeof CustomerRestrictionCreateRequestSchema
>;
export type CustomerRestrictionUpdateRequest = z.infer<
  typeof CustomerRestrictionUpdateRequestSchema
>;
export type CustomerListQuery = z.infer<typeof CustomerListQuerySchema>;
export type CustomerSummary = z.infer<typeof CustomerSummarySchema>;
export type MessageTemplateUpsertRequest = z.infer<typeof MessageTemplateUpsertRequestSchema>;
export type MenuCreateRequest = z.infer<typeof MenuCreateRequestSchema>;
export type MenuDistributeRequest = z.infer<typeof MenuDistributeRequestSchema>;
export type MenuPricesUpdateRequest = z.infer<typeof MenuPricesUpdateRequestSchema>;
export type WeeklyMenu = z.infer<typeof WeeklyMenuSchema>;
export type OrderCreateRequest = z.infer<typeof OrderCreateRequestSchema>;
export type PublicOrderCreateRequest = z.infer<typeof PublicOrderCreateRequestSchema>;
export type PublicOrderTrackRequest = z.infer<typeof PublicOrderTrackRequestSchema>;
export type PublicOrderTrackResponse = z.infer<typeof PublicOrderTrackResponseSchema>;
export type Order = z.infer<typeof OrderSchema>;
export type OrderTransitionRequest = z.infer<typeof OrderTransitionRequestSchema>;
export type OrderPaidRequest = z.infer<typeof OrderPaidRequestSchema>;
export type OrderBulkDeleteRequest = z.infer<typeof OrderBulkDeleteRequestSchema>;
export type OrderNewRequest = z.infer<typeof OrderNewRequestSchema>;
export type OrderUpdateRequest = z.infer<typeof OrderUpdateRequestSchema>;
export type OrderListQuery = z.infer<typeof OrderListQuerySchema>;
export type KitchenSummaryResponse = z.infer<typeof KitchenSummaryResponseSchema>;
export type Label = z.infer<typeof LabelSchema>;
export type LabelAlignment = z.infer<typeof LabelAlignmentSchema>;
export type LabelField = z.infer<typeof LabelFieldSchema>;
export type LabelFont = z.infer<typeof LabelFontSchema>;
export type LabelListResponse = z.infer<typeof LabelListResponseSchema>;
export type LabelSettings = z.infer<typeof LabelSettingsSchema>;
export type LabelSettingsUpdateRequest = z.infer<typeof LabelSettingsUpdateRequestSchema>;
export type ProductionReportRequest = z.infer<typeof ProductionReportRequestSchema>;
export type ProductionSnapshotRequest = z.infer<typeof ProductionSnapshotRequestSchema>;
export type SurplusConfigUpdateRequest = z.infer<typeof SurplusConfigUpdateRequestSchema>;
export type SurplusWriteoffRequest = z.infer<typeof SurplusWriteoffRequestSchema>;

/**
 * A signed-in customer's own order. Deliberately has no customerId or initialStatus: the customer
 * comes from the session, and the status is always DRAFT so an unreviewed order never counts as
 * confirmed demand.
 */
export const CustomerOrderCreateRequestSchema = z.object({
  deliveryAddress: z.string().trim().min(4).max(500),
  deliveryAddressLine2: z.string().trim().max(300).optional(),
  deliveryAddressId: UuidSchema.optional(),
  deliveryDate: z.iso.date(),
  dietaryInstructions: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  items: z
    .array(
      z.object({
        offeringId: UuidSchema,
        quantityUnits: z.number().int().positive().max(99),
        // Mismo techo duro que el pedido interno: la cantidad que vale la decide el servidor.
        selectedDishNames: z.array(z.string().trim().min(1).max(300)).min(1).max(1_000).optional(),
        selectedDishes: z.array(SelectedDishSchema).min(1).max(1_000).optional(),
      }),
    )
    .min(1)
    .max(20),
  menuId: UuidSchema,
  notes: z.string().trim().max(1000).optional(),
  paymentExpectation: z.string().trim().min(1).max(120),
});

export const CalendarEventSchema = z.object({
  day: z.iso.date(),
  done: z.boolean(),
  id: z.string(),
  kind: z.enum(['cycle_close', 'kitchen_cutoff', 'reminder']),
  notes: z.string().nullable(),
  operatingSiteName: z.string().nullable(),
  scope: z.enum(['derived', 'general', 'personal']),
  title: z.string(),
});

export const CalendarEventListResponseSchema = z.object({
  items: z.array(CalendarEventSchema),
});

export const CalendarReminderCreateRequestSchema = z.object({
  notes: z.string().trim().max(1_000).optional(),
  operatingSiteId: UuidSchema.nullable().optional(),
  remindOn: z.iso.date(),
  // Personal is private to its author; general belongs to a city's team.
  scope: z.enum(['general', 'personal']).default('personal'),
  title: z.string().trim().min(1).max(200),
});

export const CalendarReminderDoneRequestSchema = z.object({ done: z.boolean() });

export type CalendarReminderCreateRequest = z.infer<typeof CalendarReminderCreateRequestSchema>;

/**
 * Folding one customer record into another. The caller names which record survives rather than the
 * server picking: the operator is the one who knows which of the two the customer actually uses.
 */
export const CustomerMergeRequestSchema = z.object({
  mergedId: UuidSchema,
  survivorId: UuidSchema,
});

export const CustomerMergeResultSchema = z.object({
  movedAddresses: z.number().int().nonnegative(),
  movedIdentities: z.number().int().nonnegative(),
  movedOrders: z.number().int().nonnegative(),
  retiredIdentities: z.number().int().nonnegative(),
  survivorId: UuidSchema,
});

export const MergeCandidateSchema = z.object({
  customerIds: z.array(UuidSchema),
  customerNames: z.array(z.string()),
  reason: z.enum(['duplicate-contact', 'same-name']),
  value: z.string(),
});

export const MergeCandidateListResponseSchema = z.object({
  items: z.array(MergeCandidateSchema),
});

export type CustomerMergeRequest = z.infer<typeof CustomerMergeRequestSchema>;

/** Un fondo guardado en la biblioteca. Cuál está en uso lo dice `LabelSettings`. */
export const LabelBackgroundSchema = z.object({
  createdAt: IsoDateTimeSchema,
  displayName: z.string(),
  id: UuidSchema,
  imageUrl: z.string(),
});

export const LabelBackgroundListResponseSchema = z.object({
  items: z.array(LabelBackgroundSchema),
});

/**
 * Lo que entendimos de una planilla de pedidos, fila por fila, antes de escribir nada.
 *
 * Importar a ciegas crea clientes duplicados: la misma persona escrita de dos formas termina como
 * dos registros, y el día que hay que llamarla nadie sabe cuál mirar. Por eso el import tiene dos
 * pasos y éste es el primero: decir con qué coincide cada fila y dejar que una persona lo confirme.
 */
/** Una variedad de un pedido importado, ya emparejada —o no— con el menú publicado. */
export const OrderImportPreviewItemSchema = z.object({
  dishes: z.array(z.string()),
  /**
   * Null cuando la variedad y el tamaño no se reconocen en el menú publicado.
   *
   * No es un error: es la señal para que una persona elija a mano. Adivinar es la forma de cargar
   * el pedido de otra variedad sin que nadie lo note.
   */
  offeringId: UuidSchema.nullable(),
  quantityUnits: z.number().int(),
  size: z.string().nullable(),
  variety: z.string().nullable(),
});

export const OrderImportPreviewRowSchema = z.object({
  customerMatch: z.object({
    /** Nombres parecidos, cuando no hubo una coincidencia que se pueda dar por buena sola. */
    candidates: z.array(z.object({ customerId: UuidSchema, displayName: z.string() })),
    customerId: UuidSchema.nullable(),
    displayName: z.string().nullable(),
    kind: z.enum(['telefono', 'email', 'nombre', 'parecidos', 'nuevo']),
  }),
  customerName: z.string(),
  deliveryAddress: z.string().nullable(),
  /** El detalle de la dirección (piso, depto, barrio), separado de la línea 1. */
  deliveryAddressLine2: z.string().nullable().default(null),
  /**
   * El número del pedido que ya existe y parece ser el mismo, si lo hay.
   *
   * Pegar dos veces los mismos emails es lo más probable que va a pasar, y sin esto cada pegado
   * duplica los pedidos. Se avisa y no se bloquea: dos pedidos idénticos del mismo cliente son
   * legítimos si de verdad pidió dos veces.
   */
  duplicateOf: z.string().nullable(),
  email: z.string().nullable(),
  /**
   * Los pedidos que este cliente ya tiene en el período, iguales o no: para ver antes de importar
   * qué ya está cargado ("CABA-00012: Keto 250 × 1").
   */
  existingOrders: z.array(z.object({ publicNumber: z.string(), summary: z.string() })).default([]),
  items: z.array(OrderImportPreviewItemSchema).min(1),
  kind: z.enum(['email', 'spreadsheet_import']),
  /** La ciudad que dice el origen, tal como la escribió: de acá sale la ciudad sugerida. */
  locality: z.string().nullable(),
  /** La ciudad sugerida para el pedido; null si hay que elegirla. */
  operatingSiteId: UuidSchema.nullable().default(null),
  /**
   * Lo que depende de la ciudad, para cada una que se puede elegir: cada ciudad puede tener su menú,
   * con sus propias ofertas, así que cambiarla cambia con qué coincide cada línea.
   */
  bySite: z
    .record(
      z.string(),
      z.object({
        duplicateOf: z.string().nullable(),
        existingOrders: z.array(z.object({ publicNumber: z.string(), summary: z.string() })),
        items: z.array(
          z.object({ dishes: z.array(z.string()), offeringId: UuidSchema.nullable() }),
        ),
        notices: z.array(z.string()),
      }),
    )
    .default({}),
  notes: z.string().nullable(),
  paymentExpectation: z.string().nullable(),
  phone: z.string().nullable(),
  receivedOn: z.string().nullable(),
  rowNumber: z.number().int(),
  /** Lo que el lector no pudo entender de este pedido: se dice en lugar de perderse. */
  warnings: z.array(z.string()),
  /** Lo que el lector interpretó y conviene revisar, sin que sea un problema. */
  notices: z.array(z.string()).default([]),
});

/** Un mensaje del formulario sin ninguna cantidad: una pregunta, no un pedido. */
export const OrderImportInquirySchema = z.object({
  customerName: z.string(),
  /** Del formulario (2026-12-08). Las consultas guardadas antes no lo tienen. */
  deliveryAddress: z.string().nullable().optional(),
  email: z.string().nullable(),
  locality: z.string().nullable().optional(),
  message: z.string(),
  phone: z.string().nullable(),
  receivedOn: z.string().nullable(),
  rowNumber: z.number().int(),
});

export const OrderImportPreviewResponseSchema = z.object({
  /** Los mensajes que no traían ninguna cantidad, para contestarlos y no perderlos. */
  inquiries: z.array(OrderImportInquirySchema),
  items: z.array(OrderImportPreviewRowSchema),
  /** Lo que se puede elegir a mano cuando una variedad no se reconoce. */
  offerings: z.array(z.object({ id: UuidSchema, label: z.string() })),
  /** Las ciudades a las que puede ir un pedido, con su menú y sus días de reparto. */
  sites: z
    .array(
      z.object({
        deliveryDefault: z.string(),
        deliveryOptions: z.array(
          z.object({ date: z.string(), weekday: z.number().int().min(0).max(6) }),
        ),
        id: UuidSchema,
        name: z.string(),
        offerings: z.array(z.object({ id: UuidSchema, label: z.string() })),
      }),
    )
    .default([]),
  /** Cuántos bloques de lo pegado no se pudieron leer como un pedido. */
  unreadable: z.number().int(),
});

/** Los emails de pedido tal como llegan, pegados de a uno o de a muchos. */
export const OrderImportEmailPreviewRequestSchema = z.object({
  text: z.string().trim().min(1).max(200_000),
});

/** Una fila ya resuelta por una persona: con qué cliente va, o que hay que crearlo. */
export const OrderImportConfirmRequestSchema = z.object({
  /**
   * La tanda de importación: la arma el diálogo al leer la planilla y la repite si se reintenta.
   * Con ella el servidor no vuelve a crear un pedido de una fila que ya importó.
   */
  batchId: UuidSchema.optional(),
  /** Crear los pedidos ya confirmados (pide `orders.confirm`). Sin esto entran como borrador. */
  confirm: z.boolean().optional(),
  rows: z
    .array(
      z.object({
        /** El cliente elegido; sin esto se crea uno nuevo con `customerName`, `phone` y `email`. */
        customerId: UuidSchema.nullable(),
        customerName: z.string().trim().min(1).max(160),
        /** Al crear el cliente: false si ya era cliente (no es "nuevo"); sin esto, se calcula. */
        customerIsNew: z.boolean().optional(),
        deliveryAddress: z.string().trim().max(500).nullable(),
        deliveryAddressLine2: z.string().trim().max(500).nullable().optional(),
        /** El día de reparto elegido; el servidor lo valida contra los días de la ciudad. */
        deliveryDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        email: z.string().trim().max(320).nullable(),
        items: z
          .array(
            z.object({
              dishes: z.array(z.string().trim().min(1).max(160)).max(50),
              offeringId: UuidSchema,
              quantityUnits: z.number().int().min(1).max(99),
            }),
          )
          .min(1)
          .max(20),
        kind: z.enum(['email', 'spreadsheet_import']),
        notes: z.string().trim().max(1_000).nullable(),
        /** La ciudad elegida para este pedido; sin esto, la de arriba. */
        operatingSiteId: UuidSchema.optional(),
        paymentExpectation: z.string().trim().min(1).max(60),
        phone: z.string().trim().max(60).nullable(),
        rowNumber: z.number().int(),
      }),
    )
    .min(1)
    .max(500),
});

/** Un grupo de pedidos repetidos: el mismo cliente con el mismo pedido, del más viejo al más nuevo. */
export const DuplicateOrdersResponseSchema = z.object({
  groups: z.array(
    z.object({
      customerName: z.string(),
      orders: z
        .array(
          z.object({
            createdAt: z.string(),
            id: UuidSchema,
            paid: z.boolean(),
            publicNumber: z.string(),
            source: z.string(),
            status: z.string(),
            totalMinor: z.number().int(),
          }),
        )
        .min(2),
      summary: z.string(),
    }),
  ),
});

export const OrderImportConfirmResponseSchema = z.object({
  created: z.number().int(),
  /** Los pedidos creados, para poder ubicarlos al terminar de importar. */
  orderIds: z.array(z.string()).default([]),
  /** Las filas que no se pudieron crear, con el motivo: el resto sí entró. */
  failed: z.array(z.object({ reason: z.string(), rowNumber: z.number().int() })),
  /** Qué pedido quedó de cada fila: la conciliación después de importar. */
  results: z
    .array(z.object({ orderId: z.string(), publicNumber: z.string(), rowNumber: z.number().int() }))
    .default([]),
});
/**
 * Una fila de la cola de avisos: a quién hay que escribirle, qué dice el mensaje y si ya se hizo.
 *
 * La cola se deriva de los pedidos del período, no se carga: por eso acá no hay `id` de aviso
 * pendiente. Lo que identifica una fila es el pedido más la plantilla, y `status` sale de haber o
 * no encontrado un registro en `manual_notices` para ese par.
 */
export const ManualNoticeRowSchema = z.object({
  body: z.string(),
  customerDisplayName: z.string(),
  customerId: UuidSchema,
  deliveryZone: z.string().nullable(),
  note: z.string().nullable(),
  orderId: UuidSchema,
  orderPublicNumber: z.string(),
  /** El número tal como se guardó; null cuando el cliente no tiene WhatsApp cargado. */
  phone: z.string().nullable(),
  sentAt: IsoDateTimeSchema.nullable(),
  sentByDisplayName: z.string().nullable(),
  status: z.enum(['pending', 'sent', 'skipped']),
});

export const ManualNoticeListResponseSchema = z.object({
  items: z.array(ManualNoticeRowSchema),
  /** La plantilla con la que se resolvieron los textos, para que la pantalla pueda decir cuál es. */
  templateDisplayName: z.string(),
  templateKey: z.string(),
});

export const ManualNoticeMarkRequestSchema = z.object({
  body: z.string().trim().min(1).max(5_000),
  note: z.string().trim().max(500).nullable().optional(),
  orderId: UuidSchema,
  status: z.enum(['sent', 'skipped']),
  templateKey: ConfigurableKeySchema,
});

/**
 * Borrar un pedido definitivamente.
 *
 * El motivo es obligatorio y no es burocracia: cuando la fila ya no está, lo único que queda para
 * explicar qué pasó es el evento de auditoría, y un evento sin motivo sólo dice que alguien borró
 * algo.
 */
/** "Por cobrar": pedidos de períodos cerrados, sin cancelar y sin cobrar, por cliente. */
/** Exportar Por cobrar con los filtros de la pantalla (2026-12-16). */
export const ReceivablesExportQuerySchema = z.object({
  columns: z.string().max(1_000).optional(),
  cycleId: UuidSchema.optional(),
  delivery: z.enum(['pending', 'delivered']).optional(),
  sort: z.enum(['amount', 'date']).optional(),
  stage: z.enum(['due', 'upcoming']).optional(),
});

export const ReceivablesResponseSchema = z.object({
  items: z.array(
    z.object({
      customer: z.object({
        displayName: z.string(),
        id: UuidSchema,
        phone: z.string().nullable(),
        whatsapp: z.string().nullable(),
      }),
      oldestDeliveryDate: z.string().nullable(),
      orders: z.array(
        z.object({
          addressLine1: z.string(),
          addressLine2: z.string().nullable(),
          createdAt: IsoDateTimeSchema,
          currency: z.string(),
          cycleAlias: z.string(),
          cycleCloseAt: IsoDateTimeSchema,
          cycleId: UuidSchema,
          deliveryDate: z.string(),
          deliveryTimeSlot: z.string().nullable(),
          id: UuidSchema,
          items: z.string(),
          notes: z.string().nullable(),
          /** El total del pedido. `totalMinor` es lo que falta: un pago dividido puede estar a medias. */
          orderTotalMinor: z.number().int(),
          paymentExpectation: z.string(),
          publicNumber: z.string(),
          /** La ciudad y la zona del pedido (2026-12-05). */
          siteName: z.string(),
          source: z.string(),
          status: z.string(),
          totalMinor: z.number().int(),
          units: z.number().int(),
          zoneName: z.string().nullable(),
        }),
      ),
      totalMinor: z.number().int(),
    }),
  ),
});

/*
 * No cobrados (NO_COBRADOS_PLAN.md, 2026-12-05): dar de baja una deuda sin tocar el pedido.
 * Se elige qué: pedidos sueltos, todo lo de un cliente, de un período, o todo hasta un período.
 */
export const ReceivableWriteoffRequestSchema = z
  .object({
    customerId: UuidSchema.optional(),
    cycleId: UuidSchema.optional(),
    note: z.string().trim().max(500).optional(),
    orderIds: z.array(UuidSchema).min(1).max(500).optional(),
    preview: z.boolean().optional(),
    reasonId: UuidSchema,
    /** Todo lo de los períodos que abren hasta éste, inclusive. */
    upToCycleId: UuidSchema.optional(),
  })
  .refine(
    (value) =>
      [value.orderIds, value.customerId, value.cycleId, value.upToCycleId].filter(Boolean).length >=
      1,
    { message: 'Elegí qué dar de baja.' },
  );

export const ReceivableWriteoffResultSchema = z.object({
  customers: z.number().int(),
  orders: z.number().int(),
  preview: z.boolean(),
  totalMinor: z.number().int(),
});

export const ReceivableWriteoffListSchema = z.object({
  items: z.array(
    z.object({
      createdAt: IsoDateTimeSchema,
      createdByName: z.string().nullable(),
      currency: z.string(),
      customerName: z.string(),
      cycleAlias: z.string(),
      cycleId: UuidSchema,
      deliveryDate: z.string(),
      note: z.string().nullable(),
      orderId: UuidSchema,
      publicNumber: z.string(),
      reason: z.string(),
      totalMinor: z.number().int(),
    }),
  ),
});

export const ReceivableWriteoffReasonSchema = z.object({
  active: z.boolean(),
  id: UuidSchema,
  label: z.string(),
  sortOrder: z.number().int(),
});

export const ReceivableWriteoffReasonListSchema = z.object({
  items: z.array(ReceivableWriteoffReasonSchema),
});

export const ReceivableWriteoffReasonRequestSchema = z.object({
  active: z.boolean().optional(),
  label: z.string().trim().min(1).max(60),
});

/** Panel de control → Cobros, por ciudad. */
export const ReceivableSettingsSchema = z.object({
  alertDaysBeforeClose: z.number().int().min(0).max(14),
  alertIncludesCash: z.boolean(),
  countFromCycleId: UuidSchema.nullable(),
  debtAfterDays: z.number().int().min(0).max(120).nullable(),
  oldDebtWeeks: z.number().int().min(1).max(104),
  reminderTemplate: z.string().max(1000).nullable(),
});

export const ReceivableSettingsRequestSchema = ReceivableSettingsSchema.extend({
  /** Guardar lo mismo en todas las ciudades. */
  allSites: z.boolean().optional(),
});

/** Mover un pedido a otra ciudad. Con `preview` se calcula y no se guarda. */
export const OrderMoveSiteRequestSchema = z.object({
  addressId: UuidSchema.optional(),
  preview: z.boolean().optional(),
  targetSiteId: UuidSchema,
  zoneId: UuidSchema.optional(),
});

export const OrderMoveSiteResponseSchema = z.object({
  deliveryDate: z.string(),
  id: UuidSchema,
  previousDeliveryDate: z.string(),
  previousPublicNumber: z.string(),
  previousTotalMinor: z.number().int(),
  publicNumber: z.string(),
  totalMinor: z.number().int(),
});

/**
 * Mover un pedido al período anterior. Con `preview` se calcula y no se guarda; si ese período
 * está cerrado, la vista previa responde `closed: true` para ofrecer reabrirlo.
 */
export const OrderMovePeriodRequestSchema = z.object({
  preview: z.boolean().optional(),
});

/** Mover a un período elegido (2026-11-30). */
export const OrderMoveToPeriodRequestSchema = z.object({
  cycleId: UuidSchema,
  preview: z.boolean().optional(),
});

export const OrderMovePeriodResponseSchema = z.discriminatedUnion('closed', [
  z.object({
    closed: z.literal(true),
    cycleAlias: z.string(),
    cycleId: UuidSchema,
    /** A cuántos períodos queda: 1 el anterior; negativo, hacia adelante. */
    periodsBack: z.number().int().default(1),
  }),
  z.object({
    closed: z.literal(false),
    cycleAlias: z.string(),
    cycleId: UuidSchema,
    deliveryDate: z.string(),
    id: UuidSchema,
    periodsBack: z.number().int().default(1),
    previousDeliveryDate: z.string(),
    previousTotalMinor: z.number().int(),
    publicNumber: z.string(),
    totalMinor: z.number().int(),
  }),
]);

/** Mover un cliente a otra ciudad, con la zona de cada domicilio y sus pedidos abiertos. */
export const CustomerMoveSiteRequestSchema = z.object({
  addressZones: z.record(UuidSchema, UuidSchema).optional(),
  fromSiteId: UuidSchema,
  preferredZoneId: UuidSchema,
  preview: z.boolean().optional(),
  targetSiteId: UuidSchema,
});

export const CustomerMoveSiteResponseSchema = z.object({
  addresses: z.number().int(),
  orders: z.array(OrderMoveSiteResponseSchema),
});

export const OrderDeleteRequestSchema = z.object({
  // Opcional (2026-10-20): borrar un pedido de prueba no necesita explicación.
  reason: z.string().trim().max(500).optional(),
});

/** Borrar varios pedidos de una vez (2026-11-17), con un solo motivo para todos. */
export const OrderBulkDeleteRequestSchema = z.object({
  orderIds: z.array(UuidSchema).min(1).max(500),
  reason: z.string().trim().max(500).optional(),
});

export const OrderBulkDeleteResponseSchema = z.object({
  collectedMinor: z.number().int(),
  count: z.number().int(),
  publicNumbers: z.array(z.string()),
});

export const OrderDeleteResponseSchema = z.object({
  /** Cuánta plata tenía registrada, para poder decirlo en el aviso de que se borró. */
  collectedMinor: z.number().int(),
  publicNumber: z.string(),
});

/** Cómo se ubican las direcciones en una ciudad. */
/** Los días de la semana en que reparte una ciudad (0 = domingo … 6 = sábado) y el de siempre. */
/** Un punto del recorrido (salida o llegada): la dirección como se escribió y su ubicación. */
export const RoutePointSchema = z.object({
  address: z.string(),
  latitude: z.number(),
  longitude: z.number(),
});

export const DeliverySettingsSchema = z.object({
  defaultWeekday: z.number().int().min(0).max(6).nullable(),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7),
  /** De dónde sale y adónde vuelve la ruta, por defecto. */
  routeEnd: RoutePointSchema.nullable().optional(),
  routeStart: RoutePointSchema.nullable().optional(),
  /** La "Zona" del pedido sale de la zona del domicilio (2026-11-18). */
  orderZoneFromAddress: z.boolean().optional(),
});

/**
 * Guardar los días y, si vienen, la salida y la llegada por defecto escritas como dirección (o
 * link de Google Maps, o coordenadas): el servidor las ubica. Vacío borra el punto.
 */
export const DeliverySettingsUpdateSchema = z.object({
  defaultWeekday: z.number().int().min(0).max(6).nullable(),
  routeEndAddress: z.string().trim().max(500).optional(),
  routeStartAddress: z.string().trim().max(500).optional(),
  orderZoneFromAddress: z.boolean().optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7),
});

/** Cambiar la salida, la llegada o la hora de salida de una ruta. Vacío vuelve al de la ciudad. */
export type DeliverySettingsUpdate = z.infer<typeof DeliverySettingsUpdateSchema>;

export const RouteEndpointsUpdateSchema = z.object({
  departureTime: z
    .string()
    .trim()
    .regex(/^(\d{1,2}:\d{2})?$/)
    .optional(),
  endAddress: z.string().trim().max(500).optional(),
  startAddress: z.string().trim().max(500).optional(),
});
export type DeliverySettings = z.infer<typeof DeliverySettingsSchema>;

/** Las fechas de reparto que se pueden elegir para un menú, y la que va por defecto. */
export const DeliveryOptionsResponseSchema = z.object({
  defaultDate: z.string(),
  options: z.array(z.object({ date: z.string(), weekday: z.number().int().min(0).max(6) })),
  /** La ciudad completa la "Zona" del pedido con la zona del domicilio (2026-11-18). */
  zoneFromAddress: z.boolean().optional(),
});

const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Un reparto: una salida planificada de una ciudad en una fecha (DELIVERY_RUNS_PLAN.md). */
export const DeliveryRunSchema = z.object({
  autoCreated: z.boolean(),
  deliveryDate: z.string(),
  drafts: z.number().int(),
  id: UuidSchema,
  isDefault: z.boolean(),
  label: z.string(),
  noPayment: z.number().int(),
  notes: z.string().nullable(),
  operatingSiteId: UuidSchema,
  orders: z.number().int(),
  routes: z.number().int(),
  status: z.enum(['planned', 'consolidated', 'dispatched', 'closed', 'cancelled']),
  timeWindow: z.string().nullable(),
  unlocated: z.number().int(),
  varieties: z.array(z.object({ label: z.string(), units: z.number().int() })),
});

export const DeliveryRunListResponseSchema = z.object({
  runs: z.array(DeliveryRunSchema),
  /** Pedidos con fecha desde hoy que no están en ningún reparto (lista cerrada o varios a elegir). */
  unassigned: z.number().int(),
});

/** Un pedido dentro de un reparto (o sin reparto), para verlo por barrio y moverlo. */
export const DeliveryRunOrderSchema = z.object({
  customerName: z.string(),
  deliveryAddress: z.string(),
  deliveryDate: z.string(),
  deliveryRunId: UuidSchema.nullable(),
  id: UuidSchema,
  items: z.string(),
  located: z.boolean(),
  neighborhood: z.string().nullable(),
  paymentExpectation: z.string(),
  publicNumber: z.string(),
  status: z.string(),
});

export const DeliveryRunDetailSchema = z.object({
  deliveryDate: z.string(),
  id: UuidSchema,
  label: z.string(),
  operatingSiteId: UuidSchema,
  orders: z.array(DeliveryRunOrderSchema),
  status: z.string(),
});

export const DeliveryRunMoveRequestSchema = z.object({
  orderIds: z.array(UuidSchema).min(1).max(500),
});

export const DeliveryRunMoveResponseSchema = z.object({
  /** Los que cambiaron de fecha, con su cliente, para ofrecer el aviso. */
  moved: z.array(
    z.object({
      customerName: z.string(),
      orderId: UuidSchema,
      phone: z.string().nullable(),
      publicNumber: z.string(),
    }),
  ),
  total: z.number().int(),
});

/** Armar las hojas de ruta de un reparto: una, una por zona, o N (N repartidores). */
export const DeliveryRunRoutesRequestSchema = z.object({
  count: z.number().int().min(1).max(20).optional(),
  mode: z.enum(['single', 'by_zone', 'split']),
});

export const DeliveryRunRoutesResponseSchema = z.object({
  routes: z.array(z.object({ id: UuidSchema, label: z.string(), stops: z.number().int() })),
  /** Lo que no entró en ninguna hoja, para decirlo. */
  skipped: z.object({
    alreadyRouted: z.number().int(),
    drafts: z.number().int(),
    unlocated: z.number().int(),
  }),
});

/** Lo que falta resolver al cerrar la lista de un reparto. */
export const DeliveryRunConsolidateResponseSchema = z.object({
  drafts: z.number().int(),
  noPayment: z.number().int(),
  orders: z.number().int(),
  unlocated: z.number().int(),
});

export const DeliveryRunCreateRequestSchema = z.object({
  deliveryDate: IsoDateSchema,
  isDefault: z.boolean().optional(),
  label: z.string().trim().max(80).optional(),
  timeWindow: z.string().trim().max(80).nullable().optional(),
});

export const DeliveryRunUpdateRequestSchema = z
  .object({
    deliveryDate: IsoDateSchema.optional(),
    isDefault: z.boolean().optional(),
    label: z.string().trim().max(80).optional(),
    timeWindow: z.string().trim().max(80).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'No hay cambios para aplicar.' });

export const DeliveryRunUpdateResponseSchema = z.object({
  /** Los pedidos que se movieron de fecha, para ofrecer el aviso a cada cliente. */
  moved: z.array(
    z.object({
      customerName: z.string(),
      orderId: UuidSchema,
      phone: z.string().nullable(),
      publicNumber: z.string(),
    }),
  ),
  /** La nueva fecha no es uno de los días de reparto de la ciudad: se permite, con aviso. */
  outsideDeliveryDays: z.boolean(),
});

/** Lo que hay que despachar en un día, para la alerta y para armar las hojas de ruta. */
export const DispatchSummarySchema = z.object({
  date: z.string(),
  drafts: z.number().int(),
  next: z.object({ date: z.string(), total: z.number().int() }).nullable(),
  /** Los repartos de ese día, el de siempre primero: la alerta lleva directo. */
  runs: z.array(z.object({ id: UuidSchema, label: z.string() })).default([]),
  total: z.number().int(),
  unlocated: z.number().int(),
  unrouted: z.number().int(),
});

export const GeocodingSettingsSchema = z.object({
  autoAccept: z.boolean(),
  cityContext: z.string().trim().max(120).nullable(),
  confidenceThresholdPercent: z.number().int().min(50).max(100),
  radiusKm: z.number().int().min(1).max(500),
  useAi: z.boolean(),
});
export type GeocodingSettings = z.infer<typeof GeocodingSettingsSchema>;

export const GeocodingMetricsSchema = z.object({
  ai: z.object({
    calls: z.number().int(),
    failed: z.number().int(),
    inputTokens: z.number().int(),
    outputTokens: z.number().int(),
    averageLatencyMs: z.number().nullable(),
  }),
  days: z.number().int(),
  requests: z.object({
    confirmed: z.number().int(),
    failed: z.number().int(),
    noMatch: z.number().int(),
    pending: z.number().int(),
    total: z.number().int(),
  }),
});

/** El mensaje de un cliente, para que la IA proponga el pedido. */
export const OrderExtractRequestSchema = z.object({
  /** Variedades y tamaños del menú de la semana, para que la IA use esos nombres. */
  menu: z.array(z.object({ familyName: z.string(), sizes: z.array(z.string()) })).max(60),
  text: z.string().trim().min(3).max(4_000),
});

export const OrderExtractResponseSchema = z.object({
  candidate: z.object({
    confidence: z.number(),
    dishes: z.array(z.string()),
    familyName: z.string().nullable(),
    quantityUnits: z.number().int().nullable(),
    sizeName: z.string().nullable(),
  }),
  /** El teléfono que aparece en el mensaje, en forma canónica, para buscar al cliente. */
  phone: z.string().nullable(),
});

/** Lo que manda el Google Apps Script por cada mail de pedido. */
export const InboundEmailIngestSchema = z.object({
  body: z.string().max(200_000),
  date: z.string().max(100),
  from: z.string().max(500),
  messageId: z.string().trim().min(1).max(200),
  subject: z.string().max(500),
});

export const InboundEmailStatusSchema = z.enum([
  'approved',
  'discarded',
  'inquiry',
  'pending',
  'processing',
  'unreadable',
]);

export const InboundEmailSummarySchema = z.object({
  customerName: z.string().nullable(),
  fromAddress: z.string(),
  id: UuidSchema,
  itemsSummary: z.string(),
  /** La ciudad que dice el asunto; null si no dice una reconocible. */
  operatingSiteId: UuidSchema.nullable().optional(),
  receivedAt: IsoDateTimeSchema,
  siteName: z.string().nullable().optional(),
  status: InboundEmailStatusSchema,
  subject: z.string(),
});

export const InboundEmailListResponseSchema = z.object({
  items: z.array(InboundEmailSummarySchema),
});

export const InboundEmailDetailSchema = z.object({
  body: z.string(),
  fromAddress: z.string(),
  id: UuidSchema,
  orderIds: z.array(z.string()),
  /** La vista previa contra el menú y los clientes de hoy; null si no trae ningún pedido. */
  preview: OrderImportPreviewResponseSchema.nullable(),
  receivedAt: IsoDateTimeSchema,
  status: InboundEmailStatusSchema,
  subject: z.string(),
});

/** Una etiqueta de cocina: un plato, para pegar en su recipiente. */
export const KitchenLabelSchema = z.object({
  abbreviation: z.string(),
  composable: z.boolean(),
  customerName: z.string().nullable(),
  dish: z.string(),
  side: z.string().nullable(),
  sizeName: z.string().nullable(),
  orderCustomer: z.string().nullable().optional(),
  orderKey: z.string().nullable().optional(),
});

export const KitchenLabelListResponseSchema = z.object({ items: z.array(KitchenLabelSchema) });
export type KitchenLabel = z.infer<typeof KitchenLabelSchema>;

/** Si una vianda del stock lleva etiqueta con el nombre de quien la compra (2026-11-28). */
export const OrderItemNameLabelRequestSchema = z.object({ nameLabel: z.boolean() });
