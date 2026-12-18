import { sql, type SQL } from 'drizzle-orm';

/**
 * Una sola definición de "no cobrado" (NO_COBRADOS_PLAN.md §3.1, 2026-12-05).
 *
 * Antes había cuatro consultas con cuatro criterios: Por cobrar sin el cliente Stock y la deuda de
 * Clientes con él; los borradores contaban; nada sacaba los períodos de prueba. Ahora Por cobrar,
 * la deuda de Clientes, la ficha, el asistente y el Excel del cierre usan estas condiciones.
 *
 * Son SQL crudo sobre un alias (`o` o `orders`) porque se usan tanto en consultas de Drizzle como
 * en subconsultas armadas a mano.
 */

const OPERATION_TIME_ZONE = 'America/Argentina/Buenos_Aires';

function alias(name: string): string {
  if (!/^[a-z_]+$/.test(name)) throw new Error(`Alias de pedidos inválido: ${name}`);
  return name;
}

/** Lo que falta cobrar de un pedido: el total menos las partes ya cobradas de un pago dividido. */
export function owedMinorSql(name = 'orders'): SQL<number> {
  const o = alias(name);
  return sql.raw(
    `(${o}.total_minor - coalesce((select sum(p.amount_minor) from order_payment_parts p where p.order_id = ${o}.id and p.paid_at is not null), 0))`,
  ) as SQL<number>;
}

/**
 * Puede deberse: confirmado, listo o entregado (un borrador nunca se cocinó ni se entregó), sin
 * cobrar, con monto, no es del cliente Stock y no está dado de baja.
 */
export function owingSql(name = 'orders'): SQL {
  const o = alias(name);
  return sql.raw(
    `(${o}.status in ('CONFIRMED', 'READY', 'DELIVERED') and ${o}.paid_at is null and ${o}.total_minor > 0 and ${o}.customer_id not in (select id from customers where upper(trim(display_name)) = 'STOCK') and not exists (select 1 from receivable_writeoffs w where w.order_id = ${o}.id))`,
  );
}

/**
 * Ya es deuda, según los parámetros de su ciudad (Panel de control → Cobros):
 * - cuándo pasa a deuda: con el período cerrado y pasado el día de entrega (sin parámetro), o N
 *   días después de la entrega;
 * - desde qué período se cuenta: lo de los períodos que abren antes no es deuda.
 */
export function dueSql(name = 'orders'): SQL {
  return sql`(${maturedSql(name)} and ${countedSql(name)})`;
}

/** El período del pedido está cerrado en su ciudad: cerró ella, o la semana entera (2026-12-17). */
export function closedPeriodSql(name = 'orders'): SQL {
  return sql.raw(closedPeriodText(alias(name)));
}

function closedPeriodText(o: string): string {
  return `((select c.status from sales_cycles c where c.id = ${o}.sales_cycle_id) = 'CLOSED' or exists (select 1 from sales_cycle_site_dates d where d.sales_cycle_id = ${o}.sales_cycle_id and d.operating_site_id = ${o}.operating_site_id and d.closed_at is not null))`;
}

/**
 * El período cerró en su ciudad y el día de entrega ya pasó (2026-12-18). La cocina cierra antes de
 * repartir: con sólo el cierre, lo de esta semana figuraba como moroso sin haberse entregado.
 */
export function closedAndDeliveredSql(name = 'orders'): SQL {
  return sql.raw(closedAndDeliveredText(alias(name)));
}

function closedAndDeliveredText(o: string): string {
  return `(${closedPeriodText(o)} and coalesce(${o}.delivery_date < (now() at time zone '${OPERATION_TIME_ZONE}')::date, true))`;
}

/** Cuándo pasa a deuda: cerrado y pasada la entrega, o N días después de la entrega. */
function maturedSql(name: string): SQL {
  const o = alias(name);
  const settings = `site_receivable_settings s where s.operating_site_id = ${o}.operating_site_id`;
  return sql.raw(
    `(case when (select s.debt_after_days from ${settings}) is null
        then ${closedAndDeliveredText(o)}
        else ${o}.delivery_date + (select s.debt_after_days from ${settings}) <= (now() at time zone '${OPERATION_TIME_ZONE}')::date
      end)`,
  );
}

/** Desde qué período se cuenta: lo de los que abren antes no figura. */
function countedSql(name: string): SQL {
  const o = alias(name);
  return sql.raw(
    `coalesce(
        (select c.open_at from sales_cycles c where c.id = ${o}.sales_cycle_id)
          >= (select f.open_at from site_receivable_settings s join sales_cycles f on f.id = s.count_from_cycle_id where s.operating_site_id = ${o}.operating_site_id),
        true)`,
  );
}

/**
 * Sin cobrar, pero todavía no es deuda (2026-12-16): lo del período en curso y lo que falta entregar. Es el complemento
 * exacto de `receivableSql`: un pedido está en una de las dos, nunca en ambas.
 */
export function upcomingSql(name = 'orders'): SQL {
  return sql`(${owingSql(name)} and ${countedSql(name)} and (${maturedSql(name)}) is not true)`;
}

/** Es deuda hoy: las dos cosas. */
export function receivableSql(name = 'orders'): SQL {
  return sql`(${owingSql(name)} and ${dueSql(name)})`;
}
