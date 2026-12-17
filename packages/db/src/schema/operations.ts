import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from './auth.js';
import { geographicZones, neighborhoods, operatingSites } from './geography.js';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
};

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    displayName: text('display_name').notNull(),
    firstName: text('first_name'),
    lastName: text('last_name'),
    internalNotes: text('internal_notes'),
    status: text('status').default('active').notNull(),
    /*
     * "NUEVO" a mano (2026-10-22). Null: se calcula (es nuevo con a lo sumo un pedido no cancelado).
     * Sirve para saber a quién mandarle las recomendaciones para descongelar de la primera compra.
     */
    isNewOverride: boolean('is_new_override'),
    // Set when this record was merged into another. The row survives as a tombstone rather than
    // being deleted: an old link, a printed order or an audit entry pointing here must still
    // resolve to something, and it should say where the customer went.
    mergedIntoCustomerId: uuid('merged_into_customer_id'),
    ...timestamps,
  },
  (table) => [
    index('customers_display_name_idx').on(table.displayName),
    index('customers_status_idx').on(table.status),
    foreignKey({
      columns: [table.mergedIntoCustomerId],
      foreignColumns: [table.id],
      name: 'customers_merged_into_fk',
    }).onDelete('set null'),
  ],
);

export const customerOperatingSites = pgTable(
  'customer_operating_sites',
  {
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    operatingSiteId: uuid('operating_site_id')
      .notNull()
      .references(() => operatingSites.id, { onDelete: 'cascade' }),
    preferredZoneId: uuid('preferred_zone_id'),
    status: text('status').default('active').notNull(),
    internalNotes: text('internal_notes'),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.customerId, table.operatingSiteId] }),
    foreignKey({
      columns: [table.preferredZoneId, table.operatingSiteId],
      foreignColumns: [geographicZones.id, geographicZones.operatingSiteId],
      name: 'customer_operating_sites_zone_site_fk',
    }).onDelete('restrict'),
    index('customer_operating_sites_site_status_idx').on(table.operatingSiteId, table.status),
    index('customer_operating_sites_customer_idx').on(table.customerId),
  ],
);

export const customerIdentities = pgTable(
  'customer_identities',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    valueNormalized: text('value_normalized').notNull(),
    valueDisplay: text('value_display').notNull(),
    verified: boolean('verified').default(false).notNull(),
    primary: boolean('primary').default(false).notNull(),
    active: boolean('active').default(true).notNull(),
    source: text('source').default('manual').notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('customer_identities_active_value_unique')
      .on(table.type, table.valueNormalized)
      .where(sql`${table.active} = true`),
    uniqueIndex('customer_identities_primary_type_unique')
      .on(table.customerId, table.type)
      .where(sql`${table.active} = true and ${table.primary} = true`),
    index('customer_identities_customer_idx').on(table.customerId),
  ],
);

// The link between a customer *account* (a Google-login identity via customer OAuth) and the
// existing CRM `customers` record their orders belong to. Deliberately its own table rather than
// a column on `users` (auth.ts) — `users` never needs to know about the customer domain, and a
// column here would need `users` to import `operations.ts` while `operations.ts` already imports
// `users` from `auth.ts`, a real circular import. One user ↔ one customer, both directions unique:
// a customer account never spans two CRM records, and a CRM record is claimed by at most one login.
export const customerLogins = pgTable(
  'customer_logins',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .unique()
      .references(() => customers.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [index('customer_logins_customer_idx').on(table.customerId)],
);

export const customerAddresses = pgTable(
  'customer_addresses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    writtenAddress: text('written_address').notNull(),
    // Written locality. Descriptive only: an operation covers an area that may include neighbouring
    // localities, and the zone is what anchors the address operationally (ADR-031).
    city: text('city'),
    sector: text('sector'),
    geographicZoneId: uuid('geographic_zone_id')
      .notNull()
      .references(() => geographicZones.id, { onDelete: 'restrict' }),
    // El barrio dentro de la zona: agrupa las paradas en la hoja de ruta. Opcional.
    neighborhoodId: uuid('neighborhood_id').references(() => neighborhoods.id, {
      onDelete: 'set null',
    }),
    // Pre-regional free text, kept as migration evidence until every address is reclassified.
    operationalZone: text('operational_zone'),
    propertyType: text('property_type'),
    /**
     * Línea 2 del domicilio: piso, departamento, timbre, barrio, detalles de la vivienda. Se llamaba
     * "Unidad / piso"; desde 2026-10-19 es la segunda línea entera. No se geocodifica.
     */
    unit: text('unit'),
    accessNotes: text('access_notes'),
    /*
     * Cuándo se puede entregar acá: "después de las 18", "de 9 a 13", "tocar timbre 2".
     *
     * Vive con el domicilio y no con el cliente porque es una propiedad del lugar: el mismo cliente
     * recibe en su casa a la tarde y en el trabajo al mediodía. Texto libre a propósito — la
     * realidad de cada cliente no entra en un par de horas de un selector, y quien lee esto es una
     * persona manejando, no una función de ruteo.
     */
    deliveryWindow: text('delivery_window'),
    locationUrl: text('location_url'),
    latitude: numeric('latitude', { precision: 9, scale: 6 }),
    longitude: numeric('longitude', { precision: 9, scale: 6 }),
    geocodingStatus: text('geocoding_status').default('NEEDS_LOCATION').notNull(),
    primary: boolean('primary').default(false).notNull(),
    active: boolean('active').default(true).notNull(),
    source: text('source').default('manual').notNull(),
    ...timestamps,
  },
  (table) => [
    index('customer_addresses_customer_idx').on(table.customerId),
    index('customer_addresses_zone_idx').on(table.operationalZone),
    uniqueIndex('customer_addresses_primary_unique')
      .on(table.customerId)
      .where(sql`${table.active} = true and ${table.primary} = true`),
    check(
      'customer_addresses_coordinates_check',
      sql`(${table.latitude} is null and ${table.longitude} is null) or (${table.latitude} between -90 and 90 and ${table.longitude} between -180 and 180)`,
    ),
  ],
);

export const geocodingRequests = pgTable(
  'geocoding_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    addressId: uuid('address_id')
      .notNull()
      .references(() => customerAddresses.id, { onDelete: 'cascade' }),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    providerKey: text('provider_key').notNull(),
    queryText: text('query_text').notNull(),
    locationUrl: text('location_url'),
    status: text('status').default('PENDING').notNull(),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    selectedCandidateId: uuid('selected_candidate_id'),
    requestedByUserId: uuid('requested_by_user_id'),
    ...timestamps,
  },
  (table) => [
    index('geocoding_requests_address_idx').on(table.addressId, table.createdAt),
    index('geocoding_requests_status_idx').on(table.status, table.updatedAt),
  ],
);

export const geocodingCandidates = pgTable(
  'geocoding_candidates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => geocodingRequests.id, { onDelete: 'cascade' }),
    providerCandidateId: text('provider_candidate_id').notNull(),
    formattedAddress: text('formatted_address').notNull(),
    latitude: numeric('latitude', { precision: 9, scale: 6 }).notNull(),
    longitude: numeric('longitude', { precision: 9, scale: 6 }).notNull(),
    city: text('city'),
    sector: text('sector'),
    locationUrl: text('location_url'),
    confidence: numeric('confidence', { precision: 5, scale: 4 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('geocoding_candidates_provider_unique').on(
      table.requestId,
      table.providerCandidateId,
    ),
    index('geocoding_candidates_request_idx').on(table.requestId),
    check(
      'geocoding_candidates_coordinates_check',
      sql`${table.latitude} between -90 and 90 and ${table.longitude} between -180 and 180`,
    ),
    check('geocoding_candidates_confidence_check', sql`${table.confidence} between 0 and 1`),
  ],
);

export const customerPreferences = pgTable(
  'customer_preferences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    category: text('category').notNull(),
    value: text('value').notNull(),
    active: boolean('active').default(true).notNull(),
    source: text('source').default('manual').notNull(),
    ...timestamps,
  },
  (table) => [
    index('customer_preferences_customer_idx').on(table.customerId),
    uniqueIndex('customer_preferences_active_unique')
      .on(table.customerId, table.category, table.value)
      .where(sql`${table.active} = true`),
  ],
);

export const customerRestrictions = pgTable(
  'customer_restrictions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    reason: text('reason').notNull(),
    active: boolean('active').default(true).notNull(),
    createdByUserId: uuid('created_by_user_id'),
    resolvedByUserId: uuid('resolved_by_user_id'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('customer_restrictions_customer_idx').on(table.customerId),
    index('customer_restrictions_active_idx').on(table.active),
  ],
);

export const messageTemplates = pgTable(
  'message_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    key: text('key').notNull().unique(),
    displayName: text('display_name').notNull(),
    channel: text('channel').default('whatsapp').notNull(),
    actionKey: text('action_key'),
    body: text('body').notNull(),
    variables: jsonb('variables')
      .$type<string[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    scopeType: text('scope_type').default('global').notNull(),
    scopeReferenceId: text('scope_reference_id'),
    active: boolean('active').default(true).notNull(),
    createdByUserId: uuid('created_by_user_id'),
    updatedByUserId: uuid('updated_by_user_id'),
    ...timestamps,
  },
  (table) => [
    index('message_templates_action_idx').on(table.actionKey, table.active),
    index('message_templates_scope_idx').on(table.scopeType, table.scopeReferenceId),
  ],
);

export const salesCycles = pgTable(
  'sales_cycles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    alias: text('alias').notNull().unique(),
    openAt: timestamp('open_at', { withTimezone: true }).notNull(),
    partialKitchenCutoffAt: timestamp('partial_kitchen_cutoff_at', {
      withTimezone: true,
    }).notNull(),
    closeAt: timestamp('close_at', { withTimezone: true }).notNull(),
    status: text('status').default('DRAFT').notNull(),
    ...timestamps,
  },
  (table) => [
    index('sales_cycles_status_idx').on(table.status),
    check(
      'sales_cycles_cutoff_order_check',
      sql`${table.openAt} < ${table.partialKitchenCutoffAt} and ${table.partialKitchenCutoffAt} < ${table.closeAt}`,
    ),
  ],
);

/*
 * Las fechas propias de una ciudad en una semana (2026-11-16).
 *
 * La semana se crea con una sola apertura, parcial de cocina y cierre, que valen para todas las
 * ciudades. Una ciudad puede cambiar cualquiera de las tres: lo que guarda acá pisa a la de la
 * semana; lo que queda en null sigue a la semana, así que corregir la semana general todavía
 * llega a las ciudades que no se tocaron. Una fila por semana y ciudad.
 */
export const salesCycleSiteDates = pgTable(
  'sales_cycle_site_dates',
  {
    salesCycleId: uuid('sales_cycle_id')
      .notNull()
      .references(() => salesCycles.id, { onDelete: 'cascade' }),
    operatingSiteId: uuid('operating_site_id')
      .notNull()
      .references(() => operatingSites.id, { onDelete: 'cascade' }),
    openAt: timestamp('open_at', { withTimezone: true }),
    partialKitchenCutoffAt: timestamp('partial_kitchen_cutoff_at', { withTimezone: true }),
    closeAt: timestamp('close_at', { withTimezone: true }),
    /*
     * Cuándo se cerró a mano el período en esta ciudad (2026-12-17): cada cocina cierra en su
     * momento. Null es que sigue abierto acá, salvo que la semana entera esté cerrada
     * (`sales_cycles.status`), que vale para todas.
     */
    closedAt: timestamp('closed_at', { withTimezone: true }),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    ...timestamps,
  },
  (table) => [primaryKey({ columns: [table.salesCycleId, table.operatingSiteId] })],
);

// `kind` is a domain discriminator, not a reconfigurable catalog: FIXED families define their five
// dishes, COMPOSABLE ones let the customer pick five from the published universe. The engine branches
// on this value so the display name stays freely renameable (ADR-030).
export const productFamilies = pgTable(
  'product_families',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    displayName: text('display_name').notNull(),
    // "KETO": lo que va en el pie de la etiqueta de cocina. Se carga junto al nombre al armar el
    // menú; vacía, la etiqueta usa una sugerida a partir del nombre.
    abbreviation: text('abbreviation'),
    kind: text('kind').default('FIXED').notNull(),
    active: boolean('active').default(true).notNull(),
    ...timestamps,
  },
  (table) => [check('product_families_kind_check', sql`${table.kind} in ('FIXED', 'COMPOSABLE')`)],
);

// Whether a given operation may offer the composable ("Intuitivo") variety at all — decided per
// operating site, not globally, since it's enforced at distribution time (see
// PostgresOperationsService.distributeMenu), not at master-menu creation. `operatingSiteId` is
// nullable only so a stale pre-per-site row (this table shipped as a global singleton for one
// commit before this) never gets mistaken for a real per-site setting — it's simply never matched
// by the per-site lookup. "Latest row wins" per site, same pattern as surplus_configs: never
// updated in place, just appended to, so each site's own history stays inspectable.
export const menuCatalogSettings = pgTable(
  'menu_catalog_settings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    operatingSiteId: uuid('operating_site_id').references(() => operatingSites.id, {
      onDelete: 'cascade',
    }),
    intuitivoEnabled: boolean('intuitivo_enabled').default(true).notNull(),
    /*
     * Si el formulario pide indicaciones alimentarias.
     *
     * Apagado por defecto: se pidió sacarlo. Era un texto libre que llegaba a cocina con cosas que
     * cocina no puede resolver por pedido, y lo que de verdad hace falta —que un cliente no coma
     * algo— vive en las restricciones del cliente, que sí son un dato y no una nota suelta.
     *
     * Es un parámetro y no un borrado porque los pedidos viejos las tienen, y siguen mostrándose:
     * apagarlo saca el campo de los formularios, no el dato de lo que ya pasó.
     */
    dietaryInstructionsEnabled: boolean('dietary_instructions_enabled').default(false).notNull(),
    /*
     * Hasta cuántos platos admite un Intuitivo, y cómo se propone su precio cuando pasa del
     * estándar del tamaño (`product_sizes.meals_per_unit`).
     *
     * Vive acá, por ciudad, y no en el código: cobrar la parte proporcional, premiar el volumen o
     * cobrar un plato extra a precio fijo son tres decisiones comerciales distintas, y cuál se usa
     * es de quien vende. Cambiar de una a otra no puede depender de un deploy.
     */
    intuitivoMaxDishes: integer('intuitivo_max_dishes').default(15).notNull(),
    intuitivoPricingMode: text('intuitivo_pricing_mode').default('proporcional').notNull(),
    /* En diezmilésimos: 10000 es ×1, 9500 es ×0,95. Entero porque el resultado es plata, y un
       factor en coma flotante arrastra su error de representación hasta el precio. */
    intuitivoPricingFactorBp: integer('intuitivo_pricing_factor_bp').default(10_000).notNull(),
    intuitivoExtraDishMinor: integer('intuitivo_extra_dish_minor').default(0).notNull(),
    /** El escalón de redondeo, en centavos. 50000 redondea al quinientos. 0 no redondea. */
    intuitivoRoundingMinor: integer('intuitivo_rounding_minor').default(50_000).notNull(),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    ...timestamps,
  },
  (table) => [
    index('menu_catalog_settings_site_idx').on(table.operatingSiteId, table.updatedAt),
    // Un máximo menor que el estándar de cualquier tamaño dejaría el Intuitivo sin poder pedirse.
    check('menu_catalog_settings_max_dishes_check', sql`${table.intuitivoMaxDishes} >= 1`),
    check(
      'menu_catalog_settings_pricing_mode_check',
      sql`${table.intuitivoPricingMode} in ('proporcional', 'coeficiente', 'monto_fijo')`,
    ),
    check('menu_catalog_settings_factor_check', sql`${table.intuitivoPricingFactorBp} > 0`),
    check(
      'menu_catalog_settings_rounding_check',
      sql`${table.intuitivoRoundingMinor} >= 0 and ${table.intuitivoExtraDishMinor} >= 0`,
    ),
  ],
);

// Commercial size. '250' and '400' are commercial names and never express a unit of measure.
export const productSizes = pgTable(
  'product_sizes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    displayName: text('display_name').notNull(),
    mealsPerUnit: integer('meals_per_unit').default(5).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    active: boolean('active').default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    index('product_sizes_active_order_idx').on(table.active, table.sortOrder),
    check('product_sizes_meals_positive_check', sql`${table.mealsPerUnit} > 0`),
    check('product_sizes_sort_order_check', sql`${table.sortOrder} >= 0`),
  ],
);

export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productFamilyId: uuid('product_family_id')
      .notNull()
      .references(() => productFamilies.id, { onDelete: 'restrict' }),
    productSizeId: uuid('product_size_id')
      .notNull()
      .references(() => productSizes.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    displayName: text('display_name').notNull(),
    mealsPerUnit: integer('meals_per_unit').default(5).notNull(),
    active: boolean('active').default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('product_variants_family_code_unique').on(table.productFamilyId, table.code),
    uniqueIndex('product_variants_family_size_unique').on(
      table.productFamilyId,
      table.productSizeId,
    ),
    check('product_variants_meals_positive_check', sql`${table.mealsPerUnit} > 0`),
  ],
);

// A menu with no operation is the global master. Distribution materialises an independent revision
// per operation, so an order always references one concrete row and never composes global plus
// regional at order time (ADR-028).
export const weeklyMenus = pgTable(
  'weekly_menus',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    salesCycleId: uuid('sales_cycle_id')
      .notNull()
      .references(() => salesCycles.id, { onDelete: 'restrict' }),
    operatingSiteId: uuid('operating_site_id').references(() => operatingSites.id, {
      onDelete: 'restrict',
    }),
    sourceMenuId: uuid('source_menu_id'),
    status: text('status').default('DRAFT').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    revision: integer('revision').default(1).notNull(),
    ...timestamps,
  },
  (table) => [
    // One master revision per cycle, and one regional revision per cycle and operation.
    uniqueIndex('weekly_menus_master_revision_unique')
      .on(table.salesCycleId, table.revision)
      .where(sql`${table.operatingSiteId} is null`),
    uniqueIndex('weekly_menus_site_revision_unique')
      .on(table.salesCycleId, table.operatingSiteId, table.revision)
      .where(sql`${table.operatingSiteId} is not null`),
    index('weekly_menus_status_idx').on(table.status),
    index('weekly_menus_site_status_idx').on(table.operatingSiteId, table.status),
    foreignKey({
      columns: [table.sourceMenuId],
      foreignColumns: [table.id],
      name: 'weekly_menus_source_menu_fk',
    }).onDelete('set null'),
  ],
);

// Price depends on size and scope, never on the variety: two varieties of the same size cost the
// same within one menu (ADR-030). This list is the authority.
export const weeklyMenuPrices = pgTable(
  'weekly_menu_prices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weeklyMenuId: uuid('weekly_menu_id')
      .notNull()
      .references(() => weeklyMenus.id, { onDelete: 'cascade' }),
    productSizeId: uuid('product_size_id')
      .notNull()
      .references(() => productSizes.id, { onDelete: 'restrict' }),
    unitPriceMinor: integer('unit_price_minor').notNull(),
    currency: text('currency').default('ARS').notNull(),
    // Set when an operator edits this row on a distributed menu. A later distribution refreshes
    // only what nobody customised, unless it is an explicit replace (ADR-028).
    customized: boolean('customized').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('weekly_menu_prices_menu_size_unique').on(table.weeklyMenuId, table.productSizeId),
    check('weekly_menu_prices_price_check', sql`${table.unitPriceMinor} >= 0`),
  ],
);

export const weeklyMenuOfferings = pgTable(
  'weekly_menu_offerings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weeklyMenuId: uuid('weekly_menu_id')
      .notNull()
      .references(() => weeklyMenus.id, { onDelete: 'cascade' }),
    productVariantId: uuid('product_variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),
    // Deliberate per-variety exception. Null means "use the menu's price for this size", which is
    // the normal case; a value here is an explicit override an operator chose.
    unitPriceMinor: integer('unit_price_minor'),
    currency: text('currency').default('ARS').notNull(),
    // Free text shown to the customer on the public menu for this variety, this week — null means
    // no blurb, not "same as last week" (nothing carries over between weeks, same as prices).
    description: text('description'),
    active: boolean('active').default(true).notNull(),
    customized: boolean('customized').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('weekly_menu_offerings_menu_variant_unique').on(
      table.weeklyMenuId,
      table.productVariantId,
    ),
    check(
      'weekly_menu_offerings_price_check',
      sql`${table.unitPriceMinor} is null or ${table.unitPriceMinor} >= 0`,
    ),
  ],
);

export const weeklyMenuItems = pgTable(
  'weekly_menu_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    offeringId: uuid('offering_id')
      .notNull()
      .references(() => weeklyMenuOfferings.id, { onDelete: 'cascade' }),
    slot: integer('slot').notNull(),
    dishName: text('dish_name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('weekly_menu_items_offering_slot_unique').on(table.offeringId, table.slot),
    check('weekly_menu_items_slot_check', sql`${table.slot} between 1 and 5`),
  ],
);

export const orderPublicNumberSequence = pgSequence('order_public_number_seq', { startWith: 1 });

/**
 * Why an order was cancelled. A configurable catalog rather than a hardcoded enum, same criterion
 * as payment methods: the reasons a business cancels change with the business, and no engine branch
 * should identify one by name.
 *
 * `countsAsFailedDelivery` is the one flag the system reads: it marks the reasons that mean "we
 * produced it and could not hand it over", which is operationally very different from a customer
 * cancelling before the kitchen started — the food exists, and the money may already be collected.
 */
export const cancellationReasons = pgTable(
  'cancellation_reasons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull(),
    displayName: text('display_name').notNull(),
    countsAsFailedDelivery: boolean('counts_as_failed_delivery').default(false).notNull(),
    active: boolean('active').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('cancellation_reasons_code_unique').on(table.code),
    check('cancellation_reasons_code_check', sql`${table.code} ~ '^[a-z0-9]+(?:_[a-z0-9]+)*$'`),
  ],
);

/**
 * Un reparto: una salida planificada de una ciudad en una fecha, con sus pedidos
 * (DELIVERY_RUNS_PLAN.md). Puede haber más de uno por día (mañana y tarde); el marcado
 * `is_default` es al que entran solos los pedidos nuevos de esa fecha. Las hojas de ruta salen de
 * un reparto.
 *
 * Estados: `planned` (abierto, entran pedidos) → `consolidated` (lista cerrada) → `dispatched`
 * (hojas en la calle) → `closed`; además `cancelled`.
 */
export const deliveryRuns = pgTable(
  'delivery_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    operatingSiteId: uuid('operating_site_id')
      .notNull()
      .references(() => operatingSites.id, { onDelete: 'restrict' }),
    deliveryDate: date('delivery_date').notNull(),
    label: text('label').notNull(),
    // Texto libre: "de 11 a 14h". Lo lee una persona.
    timeWindow: text('time_window'),
    status: text('status').default('planned').notNull(),
    isDefault: boolean('is_default').default(true).notNull(),
    // Creado solo al llegar un pedido con esa fecha: si se queda sin pedidos, se borra solo.
    autoCreated: boolean('auto_created').default(false).notNull(),
    notes: text('notes'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    consolidatedAt: timestamp('consolidated_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('delivery_runs_site_date_idx').on(table.operatingSiteId, table.deliveryDate),
    check(
      'delivery_runs_status_check',
      sql`${table.status} in ('planned', 'consolidated', 'dispatched', 'closed', 'cancelled')`,
    ),
  ],
);

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    // Assigned transactionally from the operation's counter and prefix; no global default (ADR-028).
    publicNumber: text('public_number').notNull().unique(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    // Derived from the delivery zone, never chosen by the operator (ADR-031).
    operatingSiteId: uuid('operating_site_id')
      .notNull()
      .references(() => operatingSites.id, { onDelete: 'restrict' }),
    geographicZoneId: uuid('geographic_zone_id'),
    salesCycleId: uuid('sales_cycle_id')
      .notNull()
      .references(() => salesCycles.id, { onDelete: 'restrict' }),
    weeklyMenuId: uuid('weekly_menu_id')
      .notNull()
      .references(() => weeklyMenus.id, { onDelete: 'restrict' }),
    status: text('status').default('DRAFT').notNull(),
    source: text('source').notNull(),
    deliveryDate: date('delivery_date').notNull(),
    deliveryAddressId: uuid('delivery_address_id').references(() => customerAddresses.id, {
      onDelete: 'set null',
    }),
    /** Línea 1: calle, número y ciudad. Es lo único que se busca en el mapa. */
    deliveryAddressSnapshot: text('delivery_address_snapshot').notNull(),
    /**
     * Línea 2: piso, departamento, timbre, barrio, detalles de la vivienda. Para quien reparte; no
     * se manda al buscador de direcciones, que con esto mezclado devolvía cualquier cosa.
     */
    deliveryAddressLine2: text('delivery_address_line2'),
    deliveryLocationUrlSnapshot: text('delivery_location_url_snapshot'),
    paymentExpectation: text('payment_expectation').notNull(),
    /*
     * "NUEVO" a mano para este pedido (2026-11-01). Ser nuevo vale sólo en el período en que el
     * cliente entró: null se calcula (es su primer período con un pedido no cancelado). Se marca o
     * desmarca desde la lista, para todos sus pedidos de ese período.
     */
    isNewOverride: boolean('is_new_override'),
    notes: text('notes'),
    /*
     * Día de reparto y franja horaria tal como los anota quien carga el pedido ("martes", "9 a 12").
     * Texto libre a propósito: los piden los operadores para lo que el cliente dijo, no para
     * reemplazar la fecha de entrega ni la ventana del domicilio.
     */
    deliveryDayText: text('delivery_day_text'),
    deliveryTimeSlot: text('delivery_time_slot'),
    // Why a cancelled order was cancelled. "Cancelado" alone doesn't distinguish a customer who
    // changed their mind from a delivery that failed — and those need different follow-up.
    // Null on any order that isn't cancelled.
    cancellationReasonId: uuid('cancellation_reason_id').references(() => cancellationReasons.id, {
      onDelete: 'set null',
    }),
    cancellationNotes: text('cancellation_notes'),
    /*
     * Cancelado después de cocinarse y sus viandas pasaron al stock (2026-10-25): para el excedente
     * del período siguen contando como consumidas (están en el lote, no sobran dos veces), y si se
     * reactiva el pedido se devuelven del lote.
     */
    cancelledToStock: boolean('cancelled_to_stock').default(false).notNull(),
    /*
     * Cobrado o no, y nada más.
     *
     * Reemplaza a la sección Pagos entera —tres estados, rendiciones de repartidor, conciliación de
     * transferencias— que en producción nunca registró un solo movimiento. Lo que la operación
     * necesita saber de un pedido es si está cobrado; el resto era una contabilidad que nadie
     * llevaba. Se guarda cuándo y quién, para que el tilde no sea una afirmación anónima.
     *
     * El método sigue en `payment_expectation`: qué se espera cobrar es otra cosa que si se cobró.
     */
    paidAt: timestamp('paid_at', { withTimezone: true }),
    paidByUserId: uuid('paid_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    currency: text('currency').default('ARS').notNull(),
    totalMinor: integer('total_minor').notNull(),
    /*
     * De qué tanda de importación y qué fila salió el pedido ("<tanda>:<fila>").
     *
     * Único: tocar "Importar" dos veces, o reintentar después de un corte, no crea el mismo
     * pedido otra vez. Así se duplicaron pedidos el 2026-10-13. Nulo para lo que no se importa.
     */
    importKey: text('import_key'),
    // El reparto al que pertenece. Su fecha es siempre la del reparto. Nulo: "sin reparto".
    deliveryRunId: uuid('delivery_run_id').references(() => deliveryRuns.id, {
      onDelete: 'set null',
    }),
    ...timestamps,
  },
  (table) => [
    index('orders_delivery_run_idx').on(table.deliveryRunId),
    uniqueIndex('orders_import_key_unique')
      .on(table.importKey)
      .where(sql`${table.importKey} is not null`),
    index('orders_cycle_status_idx').on(table.salesCycleId, table.status),
    index('orders_customer_idx').on(table.customerId),
    index('orders_created_at_idx').on(table.createdAt),
    index('orders_site_status_idx').on(table.operatingSiteId, table.status),
    index('orders_site_created_at_idx').on(table.operatingSiteId, table.createdAt),
    // Estadísticas filters and groups on delivery_date in every one of its queries (the from/to
    // window, the daily series, and the comparison window's second pass), and delivery/routes
    // filters on it too. Site first, because a scoped query always pins the site.
    index('orders_site_delivery_date_idx').on(table.operatingSiteId, table.deliveryDate),
    index('orders_delivery_date_idx').on(table.deliveryDate),
    // Zone and operation cannot disagree: the pair must exist in geographic_zones. A null zone
    // leaves the constraint unenforced, which is what an order without a stored address needs.
    foreignKey({
      columns: [table.geographicZoneId, table.operatingSiteId],
      foreignColumns: [geographicZones.id, geographicZones.operatingSiteId],
      name: 'orders_zone_site_fk',
    }).onDelete('restrict'),
    check('orders_total_check', sql`${table.totalMinor} >= 0`),
  ],
);

/**
 * Un lote de stock (STOCK_LOTS_PLAN.md): viandas ya cocinadas de un período, de una variedad y un
 * tamaño, en una ciudad. "4 Keto 400 de Octubre 2 en Buenos Aires".
 *
 * Vive hasta que se vende, se da de baja o vence (un mes), no hasta que termina un período: no hay
 * que pasarlo de semana en semana. Lo disponible se calcula: `quantity_units` menos lo dado de
 * baja menos las viandas vendidas (los ítems de pedido no cancelados que apuntan al lote). Así,
 * cancelar o borrar el pedido devuelve la vianda al lote sin tocar nada.
 */
/** Un plato de un lote de Intuitivo: el nombre, de qué menú y de qué día (1 = lunes). */
export interface StockLotDish {
  dishName: string;
  familyName: string | null;
  slot: number | null;
}

/** Un pedido tal como salió en una planilla de cocina: quién y qué llevaba, en texto. */
export interface KitchenSheetOrder {
  customerName: string;
  lines: string[];
  orderId: string;
  publicNumber: string;
}

/*
 * Cada planilla de cocina que salió —descargada, impresa o copiada— (2026-10-28).
 *
 * Incidente: un pedido se canceló después de que la planilla ya había ido a cocina. Al volver a
 * bajarla el pedido ya no estaba, y no había forma de saber que se había cocinado. El consolidado
 * (`production_snapshots`) guarda sólo totales y se pisa en cada descarga. Acá queda cada salida
 * con sus pedidos, para ver qué cambió desde la última y para volver a bajarla tal como se envió.
 */
export const kitchenSheets = pgTable(
  'kitchen_sheets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    salesCycleId: uuid('sales_cycle_id')
      .notNull()
      .references(() => salesCycles.id, { onDelete: 'cascade' }),
    // Null: la planilla de todas las ciudades.
    operatingSiteId: uuid('operating_site_id').references(() => operatingSites.id, {
      onDelete: 'set null',
    }),
    format: text('format').notNull(),
    orders: jsonb('orders').$type<KitchenSheetOrder[]>().notNull(),
    // Lo que se usó para armarla: con esto se vuelve a bajar igual.
    report: jsonb('report').$type<Record<string, unknown>>().notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('kitchen_sheets_cycle_idx').on(table.salesCycleId, table.createdAt)],
);

export const stockLots = pgTable(
  'stock_lots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    operatingSiteId: uuid('operating_site_id')
      .notNull()
      .references(() => operatingSites.id, { onDelete: 'restrict' }),
    // El período en que se cocinó: su nombre es lo que se ve al lado ("Keto 400 · Octubre 2").
    salesCycleId: uuid('sales_cycle_id')
      .notNull()
      .references(() => salesCycles.id, { onDelete: 'cascade' }),
    familyName: text('family_name').notNull(),
    variantName: text('variant_name').notNull(),
    quantityUnits: integer('quantity_units').notNull(),
    writtenOffUnits: integer('written_off_units').default(0).notNull(),
    /*
     * Un Intuitivo cancelado que pasó a stock (2026-10-25): sus platos, con el menú y el día de
     * cada uno. Null en un lote de una variedad fija.
     */
    dishSelections: jsonb('dish_selections').$type<StockLotDish[]>(),
    // El pedido cancelado del que sale un lote de Intuitivo: al reactivarlo, el lote se borra.
    sourceOrderId: uuid('source_order_id').references(() => orders.id, {
      onDelete: 'set null',
    }),
    notes: text('notes'),
    // Se vende hasta un mes después del cierre de su período.
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('stock_lots_site_idx').on(table.operatingSiteId, table.expiresAt),
    check('stock_lots_quantity_check', sql`${table.quantityUnits} >= 0`),
    check(
      'stock_lots_written_off_check',
      sql`${table.writtenOffUnits} >= 0 and ${table.writtenOffUnits} <= ${table.quantityUnits}`,
    ),
  ],
);

/**
 * Un pago dividido (2026-11-17): parte en efectivo, parte por transferencia, cada parte con su
 * propio tilde de cobrado.
 *
 * Un pedido sin filas acá se paga entero con `orders.payment_expectation` y se tilda con
 * `orders.paid_at`, como siempre. Con filas, las partes suman el total del pedido y
 * `orders.paid_at` se sigue llenando, pero sólo cuando están cobradas todas: lo que mira "¿está
 * cobrado?" en el resto del sistema no tiene que saber que hay partes.
 */
export const orderPaymentParts = pgTable(
  'order_payment_parts',
  {
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    // El orden en que se muestran: 0, 1, ...
    position: integer('position').notNull(),
    // El medio, como `payment_expectation`: el nombre del catálogo de medios de pago.
    method: text('method').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    paidByUserId: uuid('paid_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.orderId, table.position] }),
    check('order_payment_parts_amount_check', sql`${table.amountMinor} > 0`),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    offeringId: uuid('offering_id').references(() => weeklyMenuOfferings.id, {
      onDelete: 'set null',
    }),
    productVariantId: uuid('product_variant_id').references(() => productVariants.id, {
      onDelete: 'set null',
    }),
    productNameSnapshot: text('product_name_snapshot').notNull(),
    variantSnapshot: text('variant_snapshot').notNull(),
    quantityUnits: integer('quantity_units').notNull(),
    unitPriceMinor: integer('unit_price_minor').notNull(),
    discountMinor: integer('discount_minor').default(0).notNull(),
    surchargeMinor: integer('surcharge_minor').default(0).notNull(),
    totalMinor: integer('total_minor').notNull(),
    /*
     * La vianda sale de un lote de stock de un período anterior (STOCK_LOTS_PLAN.md): ya está
     * cocinada, no suma a lo que hay que cocinar y descuenta del lote. Null: se cocina esta semana.
     */
    stockLotId: uuid('stock_lot_id').references(() => stockLots.id, { onDelete: 'set null' }),
    /*
     * Una vianda del stock lleva etiqueta con el nombre de quien la compra, como un Intuitivo
     * (2026-11-28): sale en el generador y en la hoja de reparto. Sólo cuenta con `stockLotId`;
     * se desmarca si la etiqueta de cuando se cocinó alcanza.
     */
    nameLabel: boolean('name_label').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('order_items_order_idx').on(table.orderId),
    index('order_items_stock_lot_idx').on(table.stockLotId),
    check('order_items_quantity_check', sql`${table.quantityUnits} > 0`),
    check(
      'order_items_money_check',
      sql`${table.unitPriceMinor} >= 0 and ${table.discountMinor} >= 0 and ${table.surchargeMinor} >= 0 and ${table.totalMinor} >= 0`,
    ),
  ],
);

export const orderItemSelections = pgTable(
  'order_item_selections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderItemId: uuid('order_item_id')
      .notNull()
      .references(() => orderItems.id, { onDelete: 'cascade' }),
    slot: integer('slot').notNull(),
    dishNameSnapshot: text('dish_name_snapshot').notNull(),
    /*
     * De qué menú sale el plato (DISH_IDENTITY_AND_DEBTORS_PLAN.md). Un plato con el mismo nombre en
     * dos menús son dos platos: el "Lomo con cebolla" de Keto no es el de Anti-Age. Se guarda el
     * renglón del menú de la semana (para llegar a su día) y además la familia y la posición como
     * texto, para que el pedido siga diciendo de dónde venía aunque se rehaga el menú. Null en los
     * pedidos viejos cuyo nombre estaba en más de un menú: no se adivina.
     */
    sourceMenuItemId: uuid('source_menu_item_id').references(() => weeklyMenuItems.id, {
      onDelete: 'set null',
    }),
    sourceFamilySnapshot: text('source_family_snapshot'),
    sourceSlot: integer('source_slot'),
  },
  (table) => [
    uniqueIndex('order_item_selections_item_slot_unique').on(table.orderItemId, table.slot),
  ],
);

export const orderDietaryInstructions = pgTable('order_dietary_instructions', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  instruction: text('instruction').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    fromStatus: text('from_status'),
    toStatus: text('to_status').notNull(),
    reason: text('reason'),
    actorUserId: uuid('actor_user_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('order_status_history_order_idx').on(table.orderId, table.createdAt)],
);

export const orderRevisions = pgTable(
  'order_revisions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    revision: integer('revision').notNull(),
    reason: text('reason').notNull(),
    actorUserId: uuid('actor_user_id'),
    snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('order_revisions_order_revision_unique').on(table.orderId, table.revision),
    index('order_revisions_order_idx').on(table.orderId, table.createdAt),
  ],
);

/**
 * Reminders on the shared calendar.
 *
 * Two scopes, and the difference is who they belong to rather than who may read them: a personal
 * reminder is private to the person who wrote it, a general one belongs to a city's team. That
 * distinction is the whole permission model here, so it is a column rather than something derived.
 *
 * Deliberately only reminders. Period closes, delivery dates and kitchen cutoffs are already facts
 * the system holds, so the calendar derives those at read time instead of copying them into rows
 * that could drift from the sales cycle they describe.
 */
export const calendarReminders = pgTable(
  'calendar_reminders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    notes: text('notes'),
    // Date, not timestamp: a reminder is for a day, and giving it a time would imply an alarm the
    // system does not have.
    remindOn: date('remind_on').notNull(),
    scope: text('scope').notNull(),
    // Null for a personal reminder, and for a general one that is not tied to a city.
    operatingSiteId: uuid('operating_site_id').references(() => operatingSites.id, {
      onDelete: 'cascade',
    }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    doneAt: timestamp('done_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('calendar_reminders_date_idx').on(table.remindOn),
    index('calendar_reminders_author_idx').on(table.createdByUserId, table.remindOn),
    check('calendar_reminders_scope_check', sql`${table.scope} in ('personal', 'general')`),
  ],
);

/**
 * Cómo se ubican las direcciones en cada ciudad.
 *
 * Una fila por ciudad; sin fila valen los valores por defecto (los de las columnas). Es
 * configuración de la ciudad y no del sistema porque lo que es "dentro de la ciudad" y cuánta
 * confianza se le pide a un resultado cambia con el lugar: CABA es compacta y el Alto Valle no.
 */
export const siteGeocodingSettings = pgTable('site_geocoding_settings', {
  operatingSiteId: uuid('operating_site_id')
    .primaryKey()
    .references(() => operatingSites.id, { onDelete: 'cascade' }),
  // Aceptar sola una ubicación segura, o dejar todo para revisar a mano.
  autoAccept: boolean('auto_accept').default(true).notNull(),
  // Confianza mínima (en %) para aceptar sola.
  confidenceThresholdPercent: integer('confidence_threshold_percent').default(90).notNull(),
  // Orienta al normalizador y al buscador: "Cipolletti, Río Negro, Argentina".
  cityContext: text('city_context'),
  // Radio máximo desde el origen de la ciudad para aceptar sola.
  radiusKm: integer('radius_km').default(60).notNull(),
  // Ordenar el texto con IA antes de buscarlo. Apagado: se busca el texto tal cual.
  useAi: boolean('use_ai').default(true).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Los días de la semana en que reparte cada ciudad (0 = domingo … 6 = sábado) y cuál es el de
 * siempre. Con días configurados, cada pedido elige uno de ellos; sin fila, se reparte el día del
 * cierre del período, como antes.
 */
export const siteDeliverySettings = pgTable(
  'site_delivery_settings',
  {
    operatingSiteId: uuid('operating_site_id')
      .primaryKey()
      .references(() => operatingSites.id, { onDelete: 'cascade' }),
    weekdays: integer('weekdays')
      .array()
      .default(sql`'{}'::integer[]`)
      .notNull(),
    defaultWeekday: integer('default_weekday'),
    /*
     * De dónde sale y adónde vuelve la ruta, por defecto (2026-10-24): la dirección como se escribió
     * y su ubicación. Cada ruta lo puede cambiar. Sin salida, se usa el origen de la ciudad.
     */
    routeStartAddress: text('route_start_address'),
    routeStartLatitude: numeric('route_start_latitude', { precision: 9, scale: 6 }),
    routeStartLongitude: numeric('route_start_longitude', { precision: 9, scale: 6 }),
    routeEndAddress: text('route_end_address'),
    routeEndLatitude: numeric('route_end_latitude', { precision: 9, scale: 6 }),
    routeEndLongitude: numeric('route_end_longitude', { precision: 9, scale: 6 }),
    /*
     * La "Zona" del pedido es la zona del domicilio (2026-11-18): en Valle y Mendoza son lo mismo y
     * se cargaba dos veces. Prendido, un pedido sin zona escrita toma la zona geográfica de su
     * domicilio. En Buenos Aires no: ahí la Zona del pedido es el barrio (Palermo) y la del
     * domicilio, CABA.
     */
    orderZoneFromAddress: boolean('order_zone_from_address').default(false).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('site_delivery_settings_weekdays_check', sql`${table.weekdays} <@ array[0,1,2,3,4,5,6]`),
    check(
      'site_delivery_settings_default_check',
      sql`${table.defaultWeekday} is null or ${table.defaultWeekday} between 0 and 6`,
    ),
  ],
);
