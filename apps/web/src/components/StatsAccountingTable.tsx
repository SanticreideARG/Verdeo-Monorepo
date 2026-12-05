import { Fragment, useState } from 'react';

import { formatDayLong } from '../lib/dates.js';
import { formatMoney, type StatsDeliveryDay, type StatsPeriodRow } from '../lib/operations.js';

type Totals = Omit<
  StatsPeriodRow,
  | 'closeAt'
  | 'customerCount'
  | 'cycleAlias'
  | 'methods'
  | 'openAt'
  | 'operatingSiteId'
  | 'operatingSiteName'
  | 'salesCycleId'
>;

const SUMMED = [
  'adjustmentMinor',
  'cancelledCount',
  'cancelledMinor',
  'cancelledToStockMinor',
  'discountMinor',
  'fromStockMinor',
  'grossMinor',
  'netMinor',
  'newCustomerCount',
  'orderCount',
  'paidMinor',
  'pendingMinor',
  'surchargeMinor',
  'units',
] as const satisfies readonly (keyof Totals)[];

export function totalsOf(rows: readonly StatsPeriodRow[]): Totals {
  const totals = Object.fromEntries(SUMMED.map((key) => [key, 0])) as Totals;
  for (const row of rows) for (const key of SUMMED) totals[key] += row[key];
  return totals;
}

/**
 * Las filas agrupadas por ciudad (2026-12-05), en el orden en que aparece cada ciudad. Con "Todas"
 * las ciudades, la tabla mezcla períodos de todas; agrupada, cada ciudad lleva su subtotal arriba.
 */
export function groupBySite<T extends { operatingSiteId: string; operatingSiteName: string }>(
  rows: readonly T[],
): { rows: T[]; siteId: string; siteName: string }[] {
  const groups = new Map<string, { rows: T[]; siteId: string; siteName: string }>();
  for (const row of rows) {
    const group = groups.get(row.operatingSiteId) ?? {
      rows: [],
      siteId: row.operatingSiteId,
      siteName: row.operatingSiteName,
    };
    group.rows.push(row);
    groups.set(row.operatingSiteId, group);
  }
  return [...groups.values()];
}

/**
 * El análisis contable de Estadísticas (STATS_REDESIGN_PLAN.md): una fila por período y ciudad, con
 * el total abajo. Mismo criterio que el informe del período —sin cancelados ni pedidos de stock en
 * lo vendido—; los cancelados van aparte porque no suman. Tocar una fila abre el detalle por medio
 * de pago. Recargos, ajustes y ventas desde stock sólo aparecen como columna si alguna fila los tiene.
 */
export function StatsAccountingTable({
  currency,
  deliveryDays,
  onDownload,
  rows,
}: {
  currency: string;
  deliveryDays: readonly StatsDeliveryDay[];
  onDownload: () => void;
  rows: StatsPeriodRow[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [segment, setSegment] = useState<'days' | 'periods'>('periods');
  const [bySite, setBySite] = useState(false);
  // Sólo tiene sentido con más de una ciudad en la tabla ("Todas" elegido arriba).
  const manySites = new Set([...rows, ...deliveryDays].map((row) => row.operatingSiteId)).size > 1;
  const grouped = bySite && manySites;
  const money = (minor: number) => formatMoney(minor, currency);
  const totals = totalsOf(rows);
  const show = {
    adjustments: rows.some((row) => row.adjustmentMinor !== 0),
    fromStock: rows.some((row) => row.fromStockMinor !== 0),
    surcharges: rows.some((row) => row.surchargeMinor !== 0),
  };
  const columns = 8 + Number(show.adjustments) + Number(show.fromStock) + Number(show.surcharges);

  const cells = (row: Totals) => (
    <>
      <td className="is-number">{row.orderCount}</td>
      <td className="is-number">{money(row.grossMinor)}</td>
      <td className="is-number">{row.discountMinor ? money(-row.discountMinor) : '—'}</td>
      {show.surcharges ? <td className="is-number">{money(row.surchargeMinor)}</td> : null}
      {show.adjustments ? <td className="is-number">{money(row.adjustmentMinor)}</td> : null}
      <td className="is-number is-emphasis">{money(row.netMinor)}</td>
      <td className="is-number">
        {money(row.paidMinor)}
        <small>
          {row.netMinor > 0 ? ` ${Math.round((row.paidMinor / row.netMinor) * 100)}%` : ''}
        </small>
      </td>
      <td className={`is-number ${row.pendingMinor > 0 ? 'is-pending' : ''}`}>
        {money(row.pendingMinor)}
      </td>
      {show.fromStock ? <td className="is-number">{money(row.fromStockMinor)}</td> : null}
      <td className="is-number is-quiet">
        {row.cancelledCount ? `${money(row.cancelledMinor)} (${row.cancelledCount})` : '—'}
      </td>
    </>
  );

  const periodRow = (row: StatsPeriodRow, withSite: boolean) => {
    const key = `${row.salesCycleId}|${row.operatingSiteId}`;
    const isOpen = open === key;
    return (
      <Fragment key={key}>
        <tr className={`stats-accounting-row ${isOpen ? 'is-open' : ''}`}>
          <td>
            <button
              aria-expanded={isOpen}
              className="stats-accounting-toggle"
              onClick={() => setOpen(isOpen ? null : key)}
              type="button"
            >
              <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
              <strong>{row.cycleAlias}</strong>
              {withSite ? <span className="text-ink-muted"> · {row.operatingSiteName}</span> : null}
            </button>
          </td>
          {cells(row)}
        </tr>
        {isOpen ? (
          <tr className="stats-accounting-detail">
            <td colSpan={columns}>
              <div className="stats-accounting-detail-grid">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Medio de pago</th>
                      <th className="is-number">Vendido</th>
                      <th className="is-number">Cobrado</th>
                      <th className="is-number">Por cobrar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {row.methods.map((method) => (
                      <tr key={method.method}>
                        <td>
                          {method.method}
                          {method.isCash && !/efectivo/i.test(method.method) ? (
                            <span className="text-ink-muted"> · efectivo</span>
                          ) : null}
                        </td>
                        <td className="is-number">{money(method.totalMinor)}</td>
                        <td className="is-number">{money(method.paidMinor)}</td>
                        <td className="is-number">{money(method.totalMinor - method.paidMinor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <dl className="stats-accounting-facts">
                  <div>
                    <dt>Clientes</dt>
                    <dd>
                      {row.customerCount} · {row.newCustomerCount} nuevo
                      {row.newCustomerCount === 1 ? '' : 's'}
                    </dd>
                  </div>
                  <div>
                    <dt>Unidades</dt>
                    <dd>{row.units}</dd>
                  </div>
                  <div>
                    <dt>Ticket promedio</dt>
                    <dd>
                      {row.orderCount ? money(Math.round(row.netMinor / row.orderCount)) : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>Cancelados a stock</dt>
                    <dd>{money(row.cancelledToStockMinor)}</dd>
                  </div>
                </dl>
              </div>
            </td>
          </tr>
        ) : null}
      </Fragment>
    );
  };

  return (
    <article className="operation-card stats-accounting">
      <header className="stats-accounting-head">
        <div>
          <h2 className="text-lg font-semibold text-forest">Análisis contable</h2>
          <p className="text-xs text-ink-muted">
            {segment === 'periods'
              ? 'Por período y ciudad. Neto vendido sin cancelados ni pedidos de stock, igual que el informe del período. Los cancelados no suman.'
              : 'Por día de reparto y ciudad, sin cancelados ni pedidos de stock o sin pago. El efectivo es lo que hay que rendir; todo lo que no es efectivo cuenta como transferencia.'}
          </p>
        </div>
        <div aria-label="Ver el análisis" className="stats-accounting-segment" role="group">
          <button
            aria-pressed={segment === 'periods'}
            onClick={() => setSegment('periods')}
            type="button"
          >
            Por período
          </button>
          <button
            aria-pressed={segment === 'days'}
            onClick={() => setSegment('days')}
            type="button"
          >
            Por día de reparto
          </button>
        </div>
        {manySites ? (
          <label className="label-switch stats-accounting-by-site">
            <input
              checked={bySite}
              onChange={(event) => setBySite(event.target.checked)}
              type="checkbox"
            />
            Agrupar por ciudad
          </label>
        ) : null}
        <button
          className="button button-secondary"
          disabled={rows.length === 0}
          onClick={onDownload}
          type="button"
        >
          Descargar Excel
        </button>
      </header>
      {segment === 'days' ? (
        <DeliveryDaysTable currency={currency} days={deliveryDays} grouped={grouped} />
      ) : rows.length === 0 ? (
        <p className="data-table-empty mt-3">Sin pedidos con estos filtros.</p>
      ) : (
        <div className="data-table-scroll mt-3">
          <table className="data-table stats-accounting-table">
            <thead>
              <tr>
                <th>Período · ciudad</th>
                <th className="is-number">Pedidos</th>
                <th className="is-number">Bruto</th>
                <th className="is-number">Descuentos</th>
                {show.surcharges ? <th className="is-number">Recargos</th> : null}
                {show.adjustments ? <th className="is-number">Ajustes</th> : null}
                <th className="is-number">Neto vendido</th>
                <th className="is-number">Cobrado</th>
                <th className="is-number">Por cobrar</th>
                {show.fromStock ? <th className="is-number">Desde stock</th> : null}
                <th className="is-number">Cancelados</th>
              </tr>
            </thead>
            <tbody>
              {grouped
                ? groupBySite(rows).map((group) => (
                    <Fragment key={group.siteId}>
                      <tr className="stats-accounting-group">
                        <td>{group.siteName}</td>
                        {cells(totalsOf(group.rows))}
                      </tr>
                      {group.rows.map((row) => periodRow(row, false))}
                    </Fragment>
                  ))
                : rows.map((row) => periodRow(row, true))}
            </tbody>
            {rows.length > 1 ? (
              <tfoot>
                <tr className="stats-accounting-total">
                  <td>Total</td>
                  {cells(totals)}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      )}
    </article>
  );
}

/** Lo que se pregunta después de cada reparto: cuánto hay que rendir y cuánto falta cobrar. */
function DeliveryDaysTable({
  currency,
  days,
  grouped,
}: {
  currency: string;
  days: readonly StatsDeliveryDay[];
  grouped: boolean;
}) {
  if (days.length === 0) {
    return <p className="data-table-empty mt-3">Sin repartos con estos filtros.</p>;
  }
  const money = (minor: number) => formatMoney(minor, currency);
  const sumOf = (list: readonly StatsDeliveryDay[], pick: (day: StatsDeliveryDay) => number) =>
    list.reduce((sum, day) => sum + pick(day), 0);
  const total = (pick: (day: StatsDeliveryDay) => number) => sumOf(days, pick);
  const counted = (minor: number, count: number) => (
    <>
      {money(minor)}
      <small> ({count})</small>
    </>
  );
  const dayRow = (day: StatsDeliveryDay, withSite: boolean) => (
    <tr key={`${day.deliveryDate}|${day.operatingSiteId}`}>
      <td>
        <strong>{formatDayLong(day.deliveryDate)}</strong>
        {withSite ? <span className="text-ink-muted"> · {day.operatingSiteName}</span> : null}
      </td>
      <td className="is-number">{day.orderCount}</td>
      <td className="is-number is-emphasis">{counted(day.cashMinor, day.cashCount)}</td>
      <td className="is-number">{counted(day.transferPaidMinor, day.transferPaidCount)}</td>
      <td className={`is-number ${day.transferPendingMinor > 0 ? 'is-pending' : ''}`}>
        {counted(day.transferPendingMinor, day.transferPendingCount)}
      </td>
      <td className="is-number">{money(day.totalMinor)}</td>
    </tr>
  );
  return (
    <div className="data-table-scroll mt-3">
      <table className="data-table stats-accounting-table">
        <thead>
          <tr>
            <th>Día de reparto · ciudad</th>
            <th className="is-number">Pedidos</th>
            <th className="is-number">Efectivo a rendir</th>
            <th className="is-number">Transferencia cobrada</th>
            <th className="is-number">Transferencia pendiente</th>
            <th className="is-number">Total</th>
          </tr>
        </thead>
        <tbody>
          {grouped
            ? groupBySite(days).map((group) => (
                <Fragment key={group.siteId}>
                  <tr className="stats-accounting-group">
                    <td>{group.siteName}</td>
                    <td className="is-number">{sumOf(group.rows, (day) => day.orderCount)}</td>
                    <td className="is-number is-emphasis">
                      {counted(
                        sumOf(group.rows, (day) => day.cashMinor),
                        sumOf(group.rows, (day) => day.cashCount),
                      )}
                    </td>
                    <td className="is-number">
                      {counted(
                        sumOf(group.rows, (day) => day.transferPaidMinor),
                        sumOf(group.rows, (day) => day.transferPaidCount),
                      )}
                    </td>
                    <td className="is-number">
                      {counted(
                        sumOf(group.rows, (day) => day.transferPendingMinor),
                        sumOf(group.rows, (day) => day.transferPendingCount),
                      )}
                    </td>
                    <td className="is-number">
                      {money(sumOf(group.rows, (day) => day.totalMinor))}
                    </td>
                  </tr>
                  {group.rows.map((day) => dayRow(day, false))}
                </Fragment>
              ))
            : days.map((day) => dayRow(day, true))}
        </tbody>
        {days.length > 1 ? (
          <tfoot>
            <tr className="stats-accounting-total">
              <td>Total</td>
              <td className="is-number">{total((day) => day.orderCount)}</td>
              <td className="is-number is-emphasis">
                {counted(
                  total((day) => day.cashMinor),
                  total((day) => day.cashCount),
                )}
              </td>
              <td className="is-number">
                {counted(
                  total((day) => day.transferPaidMinor),
                  total((day) => day.transferPaidCount),
                )}
              </td>
              <td className="is-number">
                {counted(
                  total((day) => day.transferPendingMinor),
                  total((day) => day.transferPendingCount),
                )}
              </td>
              <td className="is-number">{money(total((day) => day.totalMinor))}</td>
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
