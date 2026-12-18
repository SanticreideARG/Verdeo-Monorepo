import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { ActionButton } from '../components/ActionButton.js';
import { ColumnExportDialog } from '../components/ColumnExportDialog.js';
import { ConfirmDialog } from '../components/ConfirmDialog.js';
import { DashboardShell } from '../components/DashboardShell.js';
import { DashboardFailed, DashboardLoading } from '../components/DashboardStatus.js';
import {
  ReceivableWriteoffDialog,
  type WriteoffReason,
  type WriteoffScope,
} from '../components/ReceivableWriteoffDialog.js';
import { apiRequest, storedOperatingSiteId, storeOperatingSiteId } from '../lib/api.js';
import { formatDay, formatMoment, todayInOperation } from '../lib/dates.js';
import { errorMessage, formatMoney, orderStatusLabel } from '../lib/operations.js';
import { sourceLabel } from '../lib/orderColumns.js';
import { formatArgentinePhone, whatsappHref } from '../lib/phone.js';
import { showToast } from '../lib/toast.js';
import { useDashboardProfile } from '../lib/useDashboardProfile.js';

export interface ReceivableOrder {
  addressLine1: string;
  addressLine2: string | null;
  createdAt: string;
  currency: string;
  cycleAlias: string;
  cycleCloseAt: string;
  cycleId: string;
  deliveryDate: string;
  deliveryTimeSlot: string | null;
  id: string;
  items: string;
  notes: string | null;
  /** El total del pedido; `totalMinor` es lo que falta cobrar. */
  orderTotalMinor: number;
  paymentExpectation: string;
  publicNumber: string;
  /** Ciudad y zona del pedido (2026-12-05). */
  siteName: string;
  source: string;
  status: string;
  totalMinor: number;
  /** Cuántas viandas lleva. */
  units: number;
  zoneName: string | null;
}

export interface Receivable {
  customer: { displayName: string; id: string; phone: string | null; whatsapp: string | null };
  oldestDeliveryDate: string | null;
  orders: ReceivableOrder[];
  totalMinor: number;
}

interface Writeoff {
  createdAt: string;
  createdByName: string | null;
  currency: string;
  customerName: string;
  cycleAlias: string;
  cycleId: string;
  deliveryDate: string;
  note: string | null;
  orderId: string;
  publicNumber: string;
  reason: string;
  totalMinor: number;
}

interface CollectionSettings {
  oldDebtWeeks: number;
  reminderTemplate: string | null;
}

export interface PeriodSummary {
  alias: string;
  closeAt: string;
  customers: number;
  id: string;
  orders: number;
  totalMinor: number;
}

type Sort = 'monto' | 'antiguedad';
/** Pendientes: lo del período en curso o sin entregar. Morosos: lo que ya es deuda (2026-12-16). */
const TABS = ['pendientes', 'morosos', 'baja'] as const;
type Tab = (typeof TABS)[number];

const DELIVERIES = [
  { label: 'Todos', value: '' },
  { label: 'Por entregar', value: 'pending' },
  { label: 'Entregados', value: 'delivered' },
] as const;
export type DeliveryFilter = (typeof DELIVERIES)[number]['value'];

interface Scope {
  canSelectGlobal: boolean;
  sites: { displayName: string; id: string }[];
}

/** "hace 3 semanas": desde cuándo se debe, contado desde la entrega más vieja. */
/**
 * De dónde es la deuda, para la fila cerrada (2026-12-05): con "Todas las ciudades" no había
 * forma de saber de qué ciudad era cada cliente. Ciudades y períodos sin repetir, en orden.
 */
export function receivableWhere(receivable: Receivable): { periods: string[]; sites: string[] } {
  const unique = (values: string[]) => [...new Set(values)];
  return {
    periods: unique(receivable.orders.map((order) => order.cycleAlias)),
    sites: unique(receivable.orders.map((order) => order.siteName)),
  };
}

export function debtAge(deliveryDate: string | null, today: string): string {
  if (!deliveryDate) return '';
  const days = daysSince(deliveryDate, today);
  if (days < 7) return days <= 1 ? 'desde esta semana' : `hace ${String(days)} días`;
  const weeks = Math.floor(days / 7);
  return weeks === 1 ? 'hace 1 semana' : `hace ${String(weeks)} semanas`;
}

function daysSince(deliveryDate: string, today: string): number {
  return Math.max(
    0,
    Math.round(
      (Date.parse(`${today}T12:00:00`) - Date.parse(`${deliveryDate}T12:00:00`)) / 86_400_000,
    ),
  );
}

/** Deuda vieja (Panel de control → Cobros): se marca, no se da de baja sola. */
export function isOldDebt(deliveryDate: string | null, today: string, weeks: number): boolean {
  return deliveryDate !== null && daysSince(deliveryDate, today) >= weeks * 7;
}

/** Lo que se debe, por período: del más reciente al más viejo. */
export function periodSummaries(items: readonly Receivable[]): PeriodSummary[] {
  const byPeriod = new Map<string, PeriodSummary & { customerIds: Set<string> }>();
  for (const item of items) {
    for (const order of item.orders) {
      const entry = byPeriod.get(order.cycleId) ?? {
        alias: order.cycleAlias,
        closeAt: order.cycleCloseAt,
        customerIds: new Set<string>(),
        customers: 0,
        id: order.cycleId,
        orders: 0,
        totalMinor: 0,
      };
      entry.customerIds.add(item.customer.id);
      entry.customers = entry.customerIds.size;
      entry.orders += 1;
      entry.totalMinor += order.totalMinor;
      byPeriod.set(order.cycleId, entry);
    }
  }
  return [...byPeriod.values()]
    .map((entry) => ({
      alias: entry.alias,
      closeAt: entry.closeAt,
      customers: entry.customers,
      id: entry.id,
      orders: entry.orders,
      totalMinor: entry.totalMinor,
    }))
    .sort((left, right) => right.closeAt.localeCompare(left.closeAt));
}

/** Sólo lo de un período: cada cliente con sus pedidos de ese período y su total. */
export function inPeriod(items: readonly Receivable[], cycleId: string): Receivable[] {
  return cycleId ? keepOrders(items, (order) => order.cycleId === cycleId) : [...items];
}

/** Lo ya entregado, o lo que falta entregar. */
export function byDelivery(items: readonly Receivable[], delivery: DeliveryFilter): Receivable[] {
  return delivery
    ? keepOrders(items, (order) => (order.status === 'DELIVERED') === (delivery === 'delivered'))
    : [...items];
}

function keepOrders(
  items: readonly Receivable[],
  keep: (order: ReceivableOrder) => boolean,
): Receivable[] {
  return items.flatMap((item) => {
    const orders = item.orders.filter(keep);
    if (orders.length === 0) return [];
    return [
      {
        ...item,
        oldestDeliveryDate: orders[0]?.deliveryDate ?? null,
        orders,
        totalMinor: orders.reduce((sum, order) => sum + order.totalMinor, 0),
      },
    ];
  });
}

/**
 * El mensaje para mandarle por WhatsApp: cada pedido adeudado y el total. Con el texto del Panel de
 * control (Cobros), si hay: `{nombre}`, `{detalle}` y `{total}` se reemplazan.
 */
export function reminderText(receivable: Receivable, template?: string | null): string {
  const firstName = receivable.customer.displayName.split(/\s+/)[0] ?? '';
  const currency = receivable.orders[0]?.currency ?? 'ARS';
  const lines = receivable.orders.map(
    (order) =>
      `• ${formatDay(order.deliveryDate)}: ${order.items} — ${formatMoney(order.totalMinor, order.currency)}`,
  );
  const total = formatMoney(receivable.totalMinor, currency);
  if (template?.trim()) {
    return template
      .replaceAll('{nombre}', firstName)
      .replaceAll('{detalle}', lines.join('\n'))
      .replaceAll('{total}', total);
  }
  return [
    `¡Hola${firstName ? ` ${firstName}` : ''}! Te escribimos de Verdeo: nos figura pendiente de pago:`,
    ...lines,
    `Total: ${total}.`,
    'Si ya lo pagaste, avisanos así lo registramos. ¡Gracias!',
  ].join('\n');
}

/**
 * "Por cobrar" (DISH_IDENTITY_AND_DEBTORS_PLAN.md fase 4; NO_COBRADOS_PLAN.md, 2026-12-05).
 *
 * Los clientes con pedidos impagos, con la definición de deuda de la base: sin borradores, sin el
 * cliente Stock, sin lo dado de baja, desde el período de corte. Arriba, lo que se debe por
 * período; cada período se puede mirar solo o dar de baja entero. No es un registro aparte: cobrar
 * el pedido (acá o en Pedidos) lo saca de la lista; darlo de baja también, sin tocar el pedido.
 */
export function ReceivablesPage() {
  const { failed, logout, profile } = useDashboardProfile();
  const [due, setDue] = useState<Receivable[] | null>(null);
  // Lo sin cobrar del período en curso (2026-12-16): todavía no es deuda, va en su pestaña.
  const [upcoming, setUpcoming] = useState<Receivable[] | null>(null);
  const [writeoffs, setWriteoffs] = useState<Writeoff[] | null>(null);
  const [reasons, setReasons] = useState<WriteoffReason[]>([]);
  const [settings, setSettings] = useState<CollectionSettings>({
    oldDebtWeeks: 6,
    reminderTemplate: null,
  });
  /*
   * La pestaña y el filtro de entrega van en la dirección: cambiar de ciudad vuelve a montar la
   * pantalla, y así no se pierden. También deja enlazar directo a Morosos.
   */
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find((value) => value === params.get('vista')) ?? 'pendientes';
  const delivery: DeliveryFilter =
    DELIVERIES.find(({ value }) => value === params.get('entrega'))?.value ?? '';
  const setParam = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const [scope, setScope] = useState<Scope | null>(null);
  const [exporting, setExporting] = useState(false);
  const [period, setPeriod] = useState('');
  const [sort, setSort] = useState<Sort>('monto');
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [collecting, setCollecting] = useState<{
    customerName: string;
    orderIds: readonly string[];
    totalMinor: number;
  } | null>(null);
  const [writingOff, setWritingOff] = useState<WriteoffScope | null>(null);
  const [restoring, setRestoring] = useState<Writeoff | null>(null);

  const permissions = profile?.permissions ?? [];
  const canRead = permissions.includes('payments.read');
  // Da de baja quien puede cobrar (NO_COBRADOS_PLAN.md §6).
  const canCollect = permissions.includes('orders.edit');

  const load = useCallback(async () => {
    const [response, upcomingResponse, done, reasonList, settingsResponse] = await Promise.all([
      apiRequest('/api/v1/receivables'),
      apiRequest('/api/v1/receivables?stage=upcoming'),
      apiRequest('/api/v1/receivables/write-offs', { notify: false }),
      apiRequest('/api/v1/receivables/reasons', { notify: false }),
      apiRequest('/api/v1/receivables/settings', { notify: false }),
    ]);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      setDue([]);
    } else {
      setDue(((await response.json()) as { items: Receivable[] }).items);
    }
    if (!upcomingResponse.ok) {
      setMessage(await errorMessage(upcomingResponse));
      setUpcoming([]);
    } else {
      setUpcoming(((await upcomingResponse.json()) as { items: Receivable[] }).items);
    }
    setWriteoffs(done.ok ? ((await done.json()) as { items: Writeoff[] }).items : []);
    if (reasonList.ok) {
      setReasons(((await reasonList.json()) as { items: WriteoffReason[] }).items);
    }
    if (settingsResponse.ok) setSettings((await settingsResponse.json()) as CollectionSettings);
  }, []);

  useEffect(() => {
    if (canRead) void load();
  }, [canRead, load]);

  useEffect(() => {
    void apiRequest('/api/v1/scope', { notify: false }).then(async (response) => {
      if (response.ok) setScope((await response.json()) as Scope);
    });
  }, []);

  const inProgress = tab === 'pendientes';
  const loaded = inProgress ? upcoming : due;
  const items = useMemo(() => loaded && byDelivery(loaded, delivery), [loaded, delivery]);
  const upcomingOrders = (upcoming ?? []).reduce((sum, item) => sum + item.orders.length, 0);
  const dueOrders = (due ?? []).reduce((sum, item) => sum + item.orders.length, 0);
  const periods = useMemo(() => periodSummaries(items ?? []), [items]);
  // Si el período elegido ya no tiene deudas (se cobró o se dio de baja), se vuelve a todos.
  const activePeriod = periods.some((entry) => entry.id === period) ? period : '';

  /** Marcar como cobrado pide confirmación (2026-10-23): dice a quién y cuánto. */
  function askCollect(orderIds: readonly string[], customerName: string, totalMinor: number) {
    setCollecting({ customerName, orderIds, totalMinor });
  }

  async function collect(orderIds: readonly string[], customerName: string) {
    setMessage('');
    for (const id of orderIds) {
      const response = await apiRequest(`/api/v1/orders/${id}/paid`, {
        body: JSON.stringify({ paid: true }),
        method: 'POST',
      });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        await load();
        return;
      }
    }
    showToast(
      orderIds.length === 1
        ? `Cobro de ${customerName} registrado.`
        : `${String(orderIds.length)} cobros de ${customerName} registrados.`,
    );
    await load();
  }

  async function restore(entry: Writeoff) {
    const response = await apiRequest(`/api/v1/receivables/write-offs/${entry.orderId}`, {
      method: 'DELETE',
    });
    setRestoring(null);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    showToast(`El pedido de ${entry.customerName} volvió a Morosos.`);
    await load();
  }

  if (failed) return <DashboardFailed label="lo que hay por cobrar" />;
  if (!profile) return <DashboardLoading />;

  if (!canRead) {
    return (
      <DashboardShell profile={profile} onLogout={() => void logout()}>
        <section className="dashboard-panel">
          <h1 className="text-2xl font-semibold text-forest">Por cobrar</h1>
          <p className="mt-3 text-ink-muted">Tu usuario no tiene permiso para ver los cobros.</p>
        </section>
      </DashboardShell>
    );
  }

  const today = todayInOperation();
  const visible = inPeriod(items ?? [], activePeriod);
  const sorted = [...visible].sort((left, right) =>
    sort === 'monto'
      ? right.totalMinor - left.totalMinor
      : (left.oldestDeliveryDate ?? '').localeCompare(right.oldestDeliveryDate ?? ''),
  );
  const grandTotal = sorted.reduce((sum, item) => sum + item.totalMinor, 0);
  const currency = sorted[0]?.orders[0]?.currency ?? 'ARS';
  // Lo que todavía no es deuda no se da de baja: se cobra, o se cancela el pedido.
  const canWriteOff = canCollect && reasons.length > 0 && !inProgress;
  const tabs: { label: string; value: Tab }[] = [
    {
      label: `Pendientes${upcomingOrders > 0 ? ` (${String(upcomingOrders)})` : ''}`,
      value: 'pendientes',
    },
    { label: `Morosos${dueOrders > 0 ? ` (${String(dueOrders)})` : ''}`, value: 'morosos' },
    {
      label: `Dados de baja${writeoffs && writeoffs.length > 0 ? ` (${String(writeoffs.length)})` : ''}`,
      value: 'baja',
    },
  ];

  return (
    <DashboardShell profile={profile} onLogout={() => void logout()}>
      <section className="dashboard-panel">
        <header className="receivables-head">
          <div>
            <p className="dashboard-kicker">Cobros</p>
            <h1 className="text-2xl font-semibold text-forest">Por cobrar</h1>
            <p className="mt-1 text-sm text-ink-muted">
              {inProgress
                ? 'Pedidos sin cobrar de esta semana. Pasan solos a Morosos cuando el período cerró y ya pasó el día de entrega, o a los días de la entrega elegidos en Cobros.'
                : 'Pedidos sin cobrar de períodos cerrados, con la entrega ya pasada: lo que cuenta como deuda. Lo que se da de baja sale de acá sin cambiar el pedido ni los totales del período.'}
            </p>
          </div>
          {tab !== 'baja' && sorted.length > 0 ? (
            <p className="receivables-total">
              <strong>{formatMoney(grandTotal, currency)}</strong>
              <span>{sorted.length === 1 ? '1 cliente' : `${String(sorted.length)} clientes`}</span>
            </p>
          ) : null}
        </header>

        <div className="receivables-tabs mt-4" role="tablist">
          {tabs.map(({ label, value }) => (
            <button
              aria-selected={tab === value}
              className={tab === value ? 'is-active' : ''}
              key={value}
              onClick={() => setParam('vista', value === 'pendientes' ? '' : value)}
              role="tab"
              type="button"
            >
              {label}
            </button>
          ))}
        </div>

        {message ? (
          <p className="screen-notice mt-4" role="alert">
            {message}
          </p>
        ) : null}

        {tab !== 'baja' ? (
          <div className="receivables-filters mt-5">
            <label className="field">
              Período
              <select onChange={(event) => setPeriod(event.target.value)} value={activePeriod}>
                <option value="">Todos</option>
                {periods.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.alias}
                  </option>
                ))}
              </select>
            </label>
            {scope && scope.sites.length > 0 ? (
              <label className="field">
                Ciudad
                {/* La misma elección que la de la barra de arriba: cambiar una cambia la otra. */}
                <select
                  onChange={(event) => storeOperatingSiteId(event.target.value || null)}
                  value={storedOperatingSiteId() ?? ''}
                >
                  {scope.canSelectGlobal ? <option value="">Todas las ciudades</option> : null}
                  {scope.sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.displayName}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="field">
              Ordenar por
              <select onChange={(event) => setSort(event.target.value as Sort)} value={sort}>
                <option value="monto">Por monto</option>
                <option value="antiguedad">
                  {inProgress ? 'La entrega más próxima' : 'La deuda más vieja'}
                </option>
              </select>
            </label>
            <div aria-label="Entrega" className="receivables-delivery" role="group">
              {DELIVERIES.map(({ label, value }) => (
                <button
                  aria-pressed={delivery === value}
                  key={value}
                  onClick={() => setParam('entrega', value)}
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              className="button button-secondary"
              disabled={sorted.length === 0}
              onClick={() => setExporting(true)}
              type="button"
            >
              Exportar lista
            </button>
          </div>
        ) : null}

        {tab === 'baja' ? (
          <WriteoffList
            canRestore={canCollect}
            items={writeoffs}
            onRestore={(entry) => setRestoring(entry)}
          />
        ) : items === null ? (
          <p className="mt-6 text-ink-muted">Cargando…</p>
        ) : items.length === 0 ? (
          <p className="empty-state mt-6">
            {delivery && loaded && loaded.length > 0
              ? delivery === 'delivered'
                ? 'Nada de lo que falta cobrar está entregado todavía.'
                : 'Todo lo que falta cobrar ya está entregado.'
              : inProgress
                ? 'No hay pedidos pendientes de cobro. 🎉'
                : 'No hay deudas de períodos cerrados. 🎉'}
          </p>
        ) : (
          <>
            <h2 className="receivables-subtitle mt-5">Por período</h2>
            <ul className="receivables-periods">
              {periods.map((entry) => (
                <li className={entry.id === activePeriod ? 'is-active' : ''} key={entry.id}>
                  <button
                    aria-pressed={entry.id === activePeriod}
                    className="receivables-period-pick"
                    onClick={() => setPeriod(entry.id === activePeriod ? '' : entry.id)}
                    type="button"
                  >
                    <strong>{entry.alias}</strong>
                    <small>
                      {entry.orders === 1 ? '1 pedido' : `${String(entry.orders)} pedidos`} ·{' '}
                      {entry.customers === 1 ? '1 cliente' : `${String(entry.customers)} clientes`}
                    </small>
                    <span>{formatMoney(entry.totalMinor, currency)}</span>
                  </button>
                  {/* Da de baja el período entero, sin mirar la entrega: con ese filtro, no se ofrece. */}
                  {canWriteOff && !delivery ? (
                    <span className="receivables-period-actions">
                      <button
                        className="link-button"
                        onClick={() =>
                          setWritingOff({ cycleId: entry.id, title: `lo de ${entry.alias}` })
                        }
                        type="button"
                      >
                        Dar de baja este período
                      </button>
                      <button
                        className="link-button"
                        onClick={() =>
                          setWritingOff({
                            title: `todo lo no cobrado hasta ${entry.alias}, inclusive`,
                            upToCycleId: entry.id,
                          })
                        }
                        type="button"
                      >
                        y los anteriores
                      </button>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>

            <ul className="receivables-list mt-4">
              {sorted.map((item) => {
                const number = item.customer.whatsapp ?? item.customer.phone;
                const expanded = open === item.customer.id;
                const old =
                  !inProgress && isOldDebt(item.oldestDeliveryDate, today, settings.oldDebtWeeks);
                const where = receivableWhere(item);
                return (
                  <li
                    className={`operation-card${old ? ' is-old-debt' : ''}`}
                    key={item.customer.id}
                  >
                    <button
                      aria-expanded={expanded}
                      className="receivables-row"
                      onClick={() => setOpen(expanded ? null : item.customer.id)}
                      type="button"
                    >
                      <span className="receivables-name">
                        <strong>
                          {item.customer.displayName}
                          {where.sites.map((site) => (
                            <span className="receivables-site" key={site}>
                              {site}
                            </span>
                          ))}
                        </strong>
                        <small>
                          {item.orders.length === 1
                            ? '1 pedido'
                            : `${String(item.orders.length)} pedidos`}{' '}
                          · {where.periods.join(', ')} ·{' '}
                          {inProgress && item.oldestDeliveryDate
                            ? `entrega ${formatDay(item.oldestDeliveryDate)}`
                            : debtAge(item.oldestDeliveryDate, today)}
                          {old ? ' · deuda vieja' : ''}
                        </small>
                      </span>
                      <strong className="receivables-amount">
                        {formatMoney(item.totalMinor, item.orders[0]?.currency ?? 'ARS')}
                      </strong>
                    </button>
                    {expanded ? (
                      <div className="receivables-detail">
                        <ul>
                          {item.orders.map((order) => (
                            <li key={order.id}>
                              <span className="receivables-order">
                                <span>
                                  <Link to={`/app/pedidos/${order.id}`}>
                                    {order.publicNumber} · Entrega {formatDay(order.deliveryDate)}
                                  </Link>{' '}
                                  · {order.cycleAlias} · {orderStatusLabel(order.status)}
                                </span>
                                <small>
                                  {order.units === 1
                                    ? '1 vianda'
                                    : `${String(order.units)} viandas`}
                                  : {order.items}
                                </small>
                                <small>
                                  {order.paymentExpectation}
                                  {order.orderTotalMinor !== order.totalMinor
                                    ? ` · falta ${formatMoney(order.totalMinor, order.currency)} de ${formatMoney(order.orderTotalMinor, order.currency)}`
                                    : ` · total ${formatMoney(order.orderTotalMinor, order.currency)}`}
                                </small>
                                <small>
                                  {[
                                    order.siteName,
                                    order.zoneName,
                                    order.addressLine1,
                                    order.addressLine2,
                                    order.deliveryTimeSlot,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </small>
                                {order.notes ? <small>Nota: {order.notes}</small> : null}
                                <small>
                                  Cargado {formatMoment(order.createdAt)} ·{' '}
                                  {sourceLabel(order.source)}
                                </small>
                              </span>
                              <span className="receivables-order-actions">
                                <strong>{formatMoney(order.totalMinor, order.currency)}</strong>
                                {canCollect ? (
                                  <ActionButton
                                    className="button button-secondary"
                                    onClick={() =>
                                      askCollect(
                                        [order.id],
                                        item.customer.displayName,
                                        order.totalMinor,
                                      )
                                    }
                                    pendingLabel="Registrando…"
                                  >
                                    Cobrado
                                  </ActionButton>
                                ) : null}
                                {canWriteOff ? (
                                  <button
                                    className="link-button"
                                    onClick={() =>
                                      setWritingOff({
                                        orderIds: [order.id],
                                        title: `el pedido de ${item.customer.displayName} del ${formatDay(order.deliveryDate)}`,
                                      })
                                    }
                                    type="button"
                                  >
                                    Dar de baja
                                  </button>
                                ) : null}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <div className="receivables-actions">
                          {number ? (
                            <a
                              className="button button-secondary"
                              href={whatsappHref(
                                number,
                                reminderText(item, settings.reminderTemplate),
                              )}
                              rel="noreferrer"
                              target="_blank"
                            >
                              Avisar por WhatsApp ({formatArgentinePhone(number)})
                            </a>
                          ) : (
                            <span className="text-sm text-ink-muted">Sin teléfono cargado.</span>
                          )}
                          {canCollect && item.orders.length > 1 ? (
                            <ActionButton
                              className="button button-primary"
                              onClick={() =>
                                askCollect(
                                  item.orders.map((order) => order.id),
                                  item.customer.displayName,
                                  item.totalMinor,
                                )
                              }
                              pendingLabel="Registrando…"
                            >
                              Cobrar todo
                            </ActionButton>
                          ) : null}
                          {canWriteOff && item.orders.length > 1 ? (
                            <button
                              className="link-button"
                              onClick={() =>
                                setWritingOff({
                                  orderIds: item.orders.map((order) => order.id),
                                  title: `lo de ${item.customer.displayName}${activePeriod ? ' en este período' : ''}`,
                                })
                              }
                              type="button"
                            >
                              Dar de baja todo
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
      {exporting ? (
        <ColumnExportDialog
          endpoint="/api/v1/receivables/export"
          fileName={`verdeo-${tab}.xlsx`}
          filters={{
            cycleId: activePeriod,
            delivery,
            sort: sort === 'monto' ? 'amount' : 'date',
            stage: inProgress ? 'upcoming' : 'due',
          }}
          intro="Sale la lista con los filtros elegidos, un renglón por pedido."
          onClose={() => setExporting(false)}
          title={`Exportar ${inProgress ? 'pendientes' : 'morosos'} a Excel`}
        />
      ) : null}
      {collecting ? (
        <ConfirmDialog
          confirmLabel="Marcar como cobrado"
          detail={`${collecting.orderIds.length === 1 ? 'El pedido' : `Los ${String(collecting.orderIds.length)} pedidos`} de ${collecting.customerName} (${formatMoney(collecting.totalMinor, 'ARS')}) pasa${collecting.orderIds.length === 1 ? '' : 'n'} de pendiente a cobrado. Confirmalo sólo si el pago ya entró.`}
          onCancel={() => setCollecting(null)}
          onConfirm={async () => {
            await collect(collecting.orderIds, collecting.customerName);
            setCollecting(null);
          }}
          title="¿Ya pagó?"
        />
      ) : null}
      {writingOff ? (
        <ReceivableWriteoffDialog
          onCancel={() => setWritingOff(null)}
          onDone={(result) => {
            setWritingOff(null);
            showToast(
              `${result.orders === 1 ? '1 pedido dado' : `${String(result.orders)} pedidos dados`} de baja (${formatMoney(result.totalMinor, 'ARS')}).`,
            );
            void load();
          }}
          reasons={reasons}
          scope={writingOff}
        />
      ) : null}
      {restoring ? (
        <ConfirmDialog
          confirmLabel="Volver a Morosos"
          detail={`El pedido de ${restoring.customerName} (${formatMoney(restoring.totalMinor, restoring.currency)}, ${restoring.cycleAlias}) vuelve a figurar como no cobrado.`}
          onCancel={() => setRestoring(null)}
          onConfirm={() => restore(restoring)}
          title="¿Volver a Morosos?"
        />
      ) : null}
    </DashboardShell>
  );
}

/** Lo dado de baja: qué, cuándo, quién y por qué, con la vuelta atrás. */
function WriteoffList({
  canRestore,
  items,
  onRestore,
}: {
  canRestore: boolean;
  items: Writeoff[] | null;
  onRestore: (entry: Writeoff) => void;
}) {
  if (items === null) return <p className="mt-6 text-ink-muted">Cargando…</p>;
  if (items.length === 0) {
    return <p className="empty-state mt-6">No hay deudas dadas de baja.</p>;
  }
  return (
    <ul className="receivables-writeoffs mt-4">
      {items.map((entry) => (
        <li className="operation-card" key={entry.orderId}>
          <span>
            <strong>{entry.customerName}</strong> ·{' '}
            <Link to={`/app/pedidos/${entry.orderId}`}>
              Entrega {formatDay(entry.deliveryDate)}
            </Link>{' '}
            · {entry.cycleAlias}
            <small>
              {entry.reason}
              {entry.note ? ` — ${entry.note}` : ''} · {formatMoment(entry.createdAt)}
              {entry.createdByName ? ` · ${entry.createdByName}` : ''}
            </small>
          </span>
          <span className="receivables-order-actions">
            <strong>{formatMoney(entry.totalMinor, entry.currency)}</strong>
            {canRestore ? (
              <button className="link-button" onClick={() => onRestore(entry)} type="button">
                Volver a Morosos
              </button>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
