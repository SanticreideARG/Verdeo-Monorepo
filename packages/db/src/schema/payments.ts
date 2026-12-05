import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from './auth.js';
import { operatingSites } from './geography.js';
import { orders, salesCycles } from './operations.js';
import { deliveryRoutes } from './delivery.js';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
};

/**
 * PAYMENTS.md: "No usar un único campo mutable para representar toda la historia." `payments` is
 * the current computed state (PENDING/TO_SETTLE/PAID); `cashCollections`/`cashSettlements` are the
 * actual transaction records that state is derived from — a settlement never rewrites a
 * collection, it references it, so the history of who collected what and who later settled it
 * stays intact even after the order-level status moves on.
 */
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: 'cascade' }),
    status: text('status').default('PENDING').notNull(),
    // What the customer said they'd pay with at checkout vs what was actually collected — the doc's
    // "método solicitado/esperado vs transacciones reales". A customer can change method at any
    // point, so this is a snapshot, not a constraint on what a collection may record.
    expectedMethod: text('expected_method').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').default('ARS').notNull(),
    ...timestamps,
  },
  (table) => [
    check('payments_status_check', sql`${table.status} in ('PENDING', 'TO_SETTLE', 'PAID')`),
    check('payments_amount_check', sql`${table.amountMinor} >= 0`),
  ],
);

export const cashCollections = pgTable(
  'cash_collections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    amountMinor: integer('amount_minor').notNull(),
    method: text('method').notNull(),
    /*
     * Quién cobró: una persona del equipo, o una ruta.
     *
     * Dejó de ser obligatorio cuando el reparto dejó de hacerse con usuarios. Lo que cobra en la
     * calle hoy es quien tiene el enlace de una ruta, que no es una cuenta del sistema; lo que
     * identifica esa plata es la ruta del día. Una de las dos columnas siempre está, y eso lo fija
     * el check: una cobranza sin dueño no se puede rendir.
     */
    collectedByUserId: uuid('collected_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    deliveryRouteId: uuid('delivery_route_id').references(() => deliveryRoutes.id, {
      onDelete: 'set null',
    }),
    collectedAt: timestamp('collected_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('cash_collections_amount_check', sql`${table.amountMinor} > 0`),
    check(
      'cash_collections_origin_check',
      sql`${table.collectedByUserId} is not null or ${table.deliveryRouteId} is not null`,
    ),
  ],
);

/**
 * The admin-editable catalog behind "Método" pickers (order intake, cobro manual). `isCash`
 * decides settlement routing — recordCollection consults this by code before falling back to a
 * hardcoded heuristic, so an operator adding a new method here also decides whether it goes
 * TO_SETTLE (cash-in-hand, needs a later rendición) or straight to PAID.
 */
export const paymentMethods = pgTable(
  'payment_methods',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull(),
    displayName: text('display_name').notNull(),
    isCash: boolean('is_cash').default(false).notNull(),
    active: boolean('active').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex('payment_methods_code_unique').on(table.code)],
);

export const cashSettlements = pgTable(
  'cash_settlements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => cashCollections.id, { onDelete: 'restrict' }),
    amountMinor: integer('amount_minor').notNull(),
    settledByUserId: uuid('settled_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    receivedByUserId: uuid('received_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    settledAt: timestamp('settled_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    // One settlement per collection: a collection is either not yet settled or settled once — no
    // partial settlements in V1.
    uniqueIndex('cash_settlements_collection_unique').on(table.collectionId),
    check('cash_settlements_amount_check', sql`${table.amountMinor} > 0`),
  ],
);

/**
 * "Conciliar transferencias": proof that a transfer actually arrived, tied to the order it paid.
 *
 * A transfer today is marked paid on somebody's word — the system trusts whoever ticks the box and
 * never sees the bank. This is the evidence trail that replaces that trust: the operation code, the
 * amount, and the receipt image, recorded against one order.
 *
 * The receipt is stored as a blob URL rather than bytes; `receiptExpiresAt` records when it may be
 * purged (40 days), so the row survives as a record of the reconciliation even after the image is
 * gone. Deleting the image must never delete the fact that the payment was verified.
 */
export const transferReconciliations = pgTable(
  'transfer_reconciliations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    // The provider's own reference for the movement — 10 digits for Mercado Pago. Unique, because
    // reconciling the same transfer against two orders would double-count the money.
    operationCode: text('operation_code').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').default('ARS').notNull(),
    receiptUrl: text('receipt_url'),
    receiptExpiresAt: timestamp('receipt_expires_at', { withTimezone: true }),
    notes: text('notes'),
    reconciledByUserId: uuid('reconciled_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('transfer_reconciliations_operation_code_unique').on(table.operationCode),
    check('transfer_reconciliations_amount_check', sql`${table.amountMinor} > 0`),
    check('transfer_reconciliations_code_check', sql`${table.operationCode} ~ '^[0-9]{6,32}$'`),
  ],
);

/*
 * No cobrados (NO_COBRADOS_PLAN.md, 2026-12-05).
 *
 * Los motivos para dar de baja una deuda. Se agregan, renombran y desactivan desde el Panel de
 * control; no se borran, porque las bajas viejas guardan su nombre.
 */
export const receivableWriteoffReasons = pgTable(
  'receivable_writeoff_reasons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    label: text('label').notNull(),
    active: boolean('active').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('receivable_writeoff_reasons_label_unique').on(table.label),
    check(
      'receivable_writeoff_reasons_label_check',
      sql`length(trim(${table.label})) between 1 and 60`,
    ),
  ],
);

/*
 * Una deuda dada de baja: el pedido deja de figurar como no cobrado, sin tocar el pedido.
 *
 * No cambia `paid_at`, ni el total, ni el medio de pago: las ventas, lo cobrado, la caja del
 * reparto y los informes quedan igual. Volverla a Por cobrar es borrar la fila; las dos cosas
 * quedan en la auditoría. El motivo se guarda como texto: renombrar el motivo no reescribe la baja.
 */
export const receivableWriteoffs = pgTable(
  'receivable_writeoffs',
  {
    orderId: uuid('order_id')
      .primaryKey()
      .references(() => orders.id, { onDelete: 'cascade' }),
    reasonId: uuid('reason_id').references(() => receivableWriteoffReasons.id, {
      onDelete: 'set null',
    }),
    reason: text('reason').notNull(),
    note: text('note'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('receivable_writeoffs_reason_check', sql`length(trim(${table.reason})) between 1 and 60`),
    check(
      'receivable_writeoffs_note_check',
      sql`${table.note} is null or length(${table.note}) <= 500`,
    ),
  ],
);

/*
 * Los parámetros de los cobros de cada ciudad (Panel de control → Cobros). Sin fila, los de
 * siempre: deuda desde el primer período, al cerrar el período, aviso 2 días antes sin efectivo.
 */
export const siteReceivableSettings = pgTable(
  'site_receivable_settings',
  {
    operatingSiteId: uuid('operating_site_id')
      .primaryKey()
      .references(() => operatingSites.id, { onDelete: 'cascade' }),
    // Lo de los períodos que abren antes que éste no cuenta como deuda (los de prueba, por ejemplo).
    countFromCycleId: uuid('count_from_cycle_id').references(() => salesCycles.id, {
      onDelete: 'set null',
    }),
    // Null: al cerrar el período. Un número: esos días después de la entrega.
    debtAfterDays: integer('debt_after_days'),
    alertDaysBeforeClose: integer('alert_days_before_close').default(2).notNull(),
    alertIncludesCash: boolean('alert_includes_cash').default(false).notNull(),
    oldDebtWeeks: integer('old_debt_weeks').default(6).notNull(),
    // Null: el texto de siempre. Con {nombre}, {detalle} y {total}.
    reminderTemplate: text('reminder_template'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'site_receivable_settings_numbers_check',
      sql`(${table.debtAfterDays} is null or ${table.debtAfterDays} between 0 and 120) and ${table.alertDaysBeforeClose} between 0 and 14 and ${table.oldDebtWeeks} between 1 and 104`,
    ),
    check(
      'site_receivable_settings_template_check',
      sql`${table.reminderTemplate} is null or length(${table.reminderTemplate}) <= 1000`,
    ),
  ],
);
