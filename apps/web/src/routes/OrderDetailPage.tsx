import { TagEditor } from '../components/TagPills.js';
import { useTags } from '../lib/tags.js';
import { useCallback, useEffect, useState } from 'react';

import { Link, useParams, useSearchParams } from 'react-router-dom';

import { neighboursOf } from '../lib/orderNavigation.js';
import { DashboardShell } from '../components/DashboardShell.js';
import { CancelOrderDialog } from '../components/CancelOrderDialog.js';
import { ConfirmDialog } from '../components/ConfirmDialog.js';
import { DeliveryMap } from '../components/DeliveryMap.js';
import { DashboardFailed, DashboardLoading } from '../components/DashboardStatus.js';
import { apiRequest } from '../lib/api.js';
import { formatDayLong, formatMoment, todayInOperation } from '../lib/dates.js';
import { OrderEditForm } from '../components/OrderEditForm.js';
import {
  errorMessage,
  formatMoney,
  orderStatusLabel,
  type OrderRevision,
  type OrderStatusHistoryEntry,
  type OrderSummary,
  type WeeklyMenu,
  dishLabel,
  pickedDishes,
} from '../lib/operations.js';
import { sourceLabel } from '../lib/orderColumns.js';
import { showToast } from '../lib/toast.js';
import { ChangeCustomerDialog } from '../components/ChangeCustomerDialog.js';
import { MovePeriodDialog } from '../components/MovePeriodDialog.js';
import { MoveSiteDialog } from '../components/MoveSiteDialog.js';
import { ConfirmationMessageCard } from '../components/ConfirmationMessageCard.js';
import { LocateOrderControl } from '../components/LocateAddress.js';
import { historyActor } from '../lib/orderHistory.js';
import { paymentMethodLabel, usePaymentMethods } from '../lib/paymentMethods.js';
import { paymentStatus } from '../lib/paymentStatus.js';
import { useDashboardProfile } from '../lib/useDashboardProfile.js';

// Ya se cocinó: al cancelarlo se puede pasar a stock (2026-10-25).
const COOKED: readonly string[] = ['CONFIRMED', 'READY', 'DELIVERED'];

function statusLabel(status: OrderSummary['status'] | null): string {
  return status ? orderStatusLabel(status) : '—';
}

/** "Ver pedidos" drills into here for a single order: full detail, status history, revision
 * history, and an edit form for everything a PATCH can change — incluidos los ítems, que son lo que
 * más cambia. Todo cambio pide un motivo, igual que `orderUpdate` en el backend.
 *
 * Los ítems se editan en borradores y confirmados; de READY en adelante el backend lo rechaza,
 * porque a esa altura la cocina ya produjo contra esa composición. */
export function OrderDetailPage() {
  const { failed, logout, profile } = useDashboardProfile();
  const { id } = useParams<{ id: string }>();
  const paymentMethods = usePaymentMethods();
  const [order, setOrder] = useState<OrderSummary | null>(null);
  // Los tags que se le pueden poner (2026-11-28).
  const { tags: allTags } = useTags();
  // Si salió en una planilla de cocina y si pasó al stock (2026-10-28).
  const [kitchenStatus, setKitchenStatus] = useState<{ cancelledToStock: boolean } | null>(null);
  const [confirmToStock, setConfirmToStock] = useState(false);
  const [history, setHistory] = useState<OrderStatusHistoryEntry[]>([]);
  const [revisions, setRevisions] = useState<OrderRevision[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [message, setMessage] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  // "Editar" desde el menú ⋯ de la lista llega con ?editar=1: la ficha abre ya en edición.
  const [searchParams] = useSearchParams();
  const [editing, setEditing] = useState(() => searchParams.get('editar') === '1');
  const [moving, setMoving] = useState(false);
  // Mover a otro período (2026-11-30): el modal para elegir a cuál.
  const [movingPeriod, setMovingPeriod] = useState(false);
  const [changingCustomer, setChangingCustomer] = useState(false);
  /*
   * A qué semana pertenece el pedido.
   *
   * La ficha mostraba cliente, contacto, domicilio, entrega y pago, pero no la semana — que es la
   * que determina qué menú se le pudo vender y si todavía se puede editar.
   */
  const [cycle, setCycle] = useState<{ alias: string; id: string } | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const [orderResponse, historyResponse, revisionResponse] = await Promise.all([
      apiRequest(`/api/v1/orders/${id}`),
      apiRequest(`/api/v1/orders/${id}/history`),
      apiRequest(`/api/v1/orders/${id}/revisions`),
    ]);
    void apiRequest(`/api/v1/orders/${id}/kitchen-status`, { notify: false }).then(
      async (response) => {
        if (response.ok) setKitchenStatus((await response.json()) as { cancelledToStock: boolean });
      },
    );
    if (orderResponse.status === 404) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    if (!orderResponse.ok) {
      setMessage(await errorMessage(orderResponse));
      setLoading(false);
      return;
    }
    const loaded = (await orderResponse.json()) as OrderSummary;
    setOrder(loaded);
    // El menú del pedido, para mostrar su semana. Falla en silencio: la ficha se ve igual.
    void apiRequest('/api/v1/menus')
      .then(async (response) => {
        if (!response.ok) return;
        const menus = ((await response.json()) as { items: WeeklyMenu[] }).items;
        const menu = menus.find((candidate) => candidate.id === loaded.menuId);
        setCycle(menu ? { alias: menu.cycle.alias, id: menu.cycle.id } : null);
      })
      .catch(() => undefined);
    if (historyResponse.ok) {
      setHistory(((await historyResponse.json()) as { items: OrderStatusHistoryEntry[] }).items);
    }
    if (revisionResponse.ok) {
      setRevisions(((await revisionResponse.json()) as { items: OrderRevision[] }).items);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    if (!profile?.permissions.includes('orders.read')) return;
    void load();
  }, [load, profile?.permissions]);

  // Con Anterior y Siguiente se pasa a otro pedido sin salir de la página: lo abierto se cierra.
  useEffect(() => {
    setEditing(false);
    setMessage('');
  }, [id]);

  async function transition(status: OrderSummary['status']) {
    if (!order) return;
    if (status === 'CANCELLED') {
      setCancelOpen(true);
      return;
    }
    setMessage('');
    const response = await apiRequest(`/api/v1/orders/${order.id}/status`, {
      body: JSON.stringify({ confirmedReversal: false, status }),
      method: 'POST',
    });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    showToast(`Pedido actualizado a ${status}.`);
    await load();
  }

  async function cancelOrder({
    notes,
    reasonId,
    toStock,
  }: {
    notes: string;
    reasonId: string;
    toStock: boolean;
  }) {
    if (!order) return;
    const response = await apiRequest(`/api/v1/orders/${order.id}/status`, {
      body: JSON.stringify({
        cancellationNotes: notes || undefined,
        cancellationReasonId: reasonId,
        confirmedReversal: false,
        status: 'CANCELLED',
        toStock,
      }),
      method: 'POST',
    });
    if (!response.ok) throw new Error(await errorMessage(response));
    setCancelOpen(false);
    showToast(toStock ? 'Pedido cancelado. Sus menús pasaron al stock.' : 'Pedido cancelado.');
    await load();
  }

  /*
   * Un cancelado que ya estaba cocinado y no pasó al stock al cancelarse (2026-10-28): sus viandas
   * pasan ahora, al mismo lote que se habría armado entonces.
   */
  async function sendToStock() {
    if (!order) return;
    const response = await apiRequest(`/api/v1/orders/${order.id}/to-stock`, { method: 'POST' });
    setConfirmToStock(false);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    showToast('Sus menús pasaron al stock de períodos anteriores.');
    await load();
  }

  if (failed) return <DashboardFailed label="el pedido" />;
  if (!profile) return <DashboardLoading />;

  if (!profile.permissions.includes('orders.read')) {
    return (
      <DashboardShell profile={profile} onLogout={() => void logout()}>
        <section className="dashboard-panel">
          <h1 className="text-2xl font-semibold text-forest">Pedido</h1>
          <p className="mt-3 text-ink-muted">Tu usuario no tiene permiso para ver pedidos.</p>
        </section>
      </DashboardShell>
    );
  }

  if (loading) return <DashboardLoading />;

  if (notFound || !order) {
    return (
      <DashboardShell profile={profile} onLogout={() => void logout()}>
        <section className="dashboard-panel">
          <h1 className="text-2xl font-semibold text-forest">Pedido no encontrado</h1>
          <Link className="button button-secondary mt-5 inline-flex" to="/app/pedidos">
            Volver a Ver pedidos
          </Link>
        </section>
      </DashboardShell>
    );
  }

  const canEdit = profile.permissions.includes('orders.edit');

  async function setNameLabel(itemId: string, nameLabel: boolean) {
    if (!order) return;
    const response = await apiRequest(`/api/v1/orders/${order.id}/items/${itemId}/name-label`, {
      body: JSON.stringify({ nameLabel }),
      method: 'PATCH',
    });
    if (!response.ok) {
      showToast(await errorMessage(response), 'error');
      return;
    }
    setOrder({
      ...order,
      items: order.items.map((item) =>
        item.id === itemId && item.stockLot
          ? { ...item, stockLot: { ...item.stockLot, nameLabel } }
          : item,
      ),
    });
    showToast(
      nameLabel
        ? 'Sale en Etiquetas con el nombre del cliente.'
        : 'Ya no sale en Etiquetas: lleva la de cuando se cocinó.',
    );
  }
  const payment = paymentStatus(order, paymentMethods, todayInOperation());
  const neighbours = neighboursOf(order.id);
  const canConfirm = profile.permissions.includes('orders.confirm');
  const canCancel = profile.permissions.includes('orders.cancel');
  // Cancelado sin pasar a stock: se ofrece pasarlo después, si resulta que ya estaba cocinado.
  const canSendToStock =
    canCancel && order.status === 'CANCELLED' && kitchenStatus?.cancelledToStock === false;

  return (
    <DashboardShell profile={profile} onLogout={() => void logout()}>
      <section className="dashboard-panel">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="dashboard-kicker">Pedidos</p>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold text-forest">{order.customer.displayName}</h1>
              <span className="status-chip">{orderStatusLabel(order.status)}</span>
            </div>
            <div className="mt-2">
              <TagEditor
                allTags={allTags}
                canEdit={canEdit}
                onChange={(tags) => setOrder({ ...order, tags })}
                siteId={order.operatingSiteId ?? null}
                tags={order.tags ?? []}
                target={{ orderId: order.id }}
              />
            </div>
          </div>
          <div className="order-detail-nav">
            {/*
              Anterior y siguiente, en el orden de la lista de la que se vino (con sus filtros):
              revisar los pedidos del día uno detrás del otro sin volver a la lista cada vez.
            */}
            {neighbours.position ? (
              <span className="order-detail-nav-steps">
                {neighbours.previous ? (
                  <Link
                    aria-label="Pedido anterior"
                    className="button button-secondary"
                    to={`/app/pedidos/${neighbours.previous.id}`}
                  >
                    ← Anterior
                  </Link>
                ) : null}
                <small>
                  {neighbours.position.index} de {neighbours.position.total}
                </small>
                {neighbours.next ? (
                  <Link
                    aria-label="Pedido siguiente"
                    className="button button-secondary"
                    to={`/app/pedidos/${neighbours.next.id}`}
                  >
                    Siguiente →
                  </Link>
                ) : null}
              </span>
            ) : null}
            <Link
              aria-label="Volver a Ver pedidos"
              className="button button-secondary order-detail-back"
              to="/app/pedidos"
            >
              ← Pedidos
            </Link>
          </div>
        </header>

        {message ? (
          <p className="screen-notice mt-5" role="alert">
            {message}
          </p>
        ) : null}

        <div className="order-actions mt-6 flex flex-wrap items-start gap-2">
          {order.status === 'DRAFT' && canConfirm ? (
            <button className="button button-primary" onClick={() => void transition('CONFIRMED')}>
              Confirmar
            </button>
          ) : null}
          {order.status === 'CONFIRMED' && canEdit ? (
            <button
              className="button button-secondary"
              onClick={() => void transition('DELIVERED')}
            >
              Marcar entregado
            </button>
          ) : null}
          {canSendToStock ? (
            <button
              className="button button-secondary"
              onClick={() => setConfirmToStock(true)}
              type="button"
            >
              Pasar sus menús a stock
            </button>
          ) : null}
          {['DRAFT', 'CONFIRMED'].includes(order.status) && canCancel ? (
            <button
              className="button button-secondary"
              onClick={() => void transition('CANCELLED')}
            >
              Cancelar
            </button>
          ) : null}
          {canEdit ? (
            <button
              className="button button-secondary"
              onClick={() => setEditing((current) => !current)}
              type="button"
            >
              {editing ? 'Cerrar edición' : 'Editar pedido'}
            </button>
          ) : null}
          {/* Las etiquetas salen en lote desde Etiquetas (por zona); acá, ubicar la dirección. */}
          {canEdit ? (
            <LocateOrderControl
              key={order.id}
              address={order.deliveryAddress}
              onLocated={() => void load()}
              orderId={order.id}
            />
          ) : null}
        </div>

        {editing && canEdit ? (
          <OrderEditForm
            className="operation-card mt-6"
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              void load();
            }}
            order={order}
          />
        ) : null}

        {/*
         * Los datos a la izquierda y el mapa a la derecha; en el teléfono, el mapa debajo. Encontrar
         * la puerta y llamar al cliente son las dos acciones que siguen a abrir un pedido, y las dos
         * significaban salir de la pantalla.
         */}
        <div className="order-page-body mt-8">
          <dl className="order-facts">
            <div>
              <dt>Cliente</dt>
              <dd>
                <Link className="underline" to={`/app/clientes?customerId=${order.customer.id}`}>
                  {order.customer.displayName}
                </Link>
              </dd>
            </div>
            {order.customer.phone || order.customer.whatsapp ? (
              <div>
                <dt>Teléfono</dt>
                <dd>
                  {/* tel: and wa.me so a click dials or opens the chat, rather than being text to
                    copy by hand. */}
                  {order.customer.phone ? (
                    <a href={`tel:${order.customer.phone.replace(/[^+\d]/g, '')}`}>
                      {order.customer.phone}
                    </a>
                  ) : null}
                  {order.customer.whatsapp ? (
                    <>
                      {order.customer.phone ? ' · ' : ''}
                      <a
                        href={`https://wa.me/${order.customer.whatsapp.replace(/\D/g, '')}`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        WhatsApp
                      </a>
                    </>
                  ) : null}
                </dd>
              </div>
            ) : null}
            {order.customer.email ? (
              <div>
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${order.customer.email}`}>{order.customer.email}</a>
                </dd>
              </div>
            ) : null}
            <div className="order-facts-wide">
              <dt>Dirección de entrega</dt>
              <dd>
                {order.deliveryAddress}
                {order.deliveryAddressLine2 ? (
                  <span className="address-line2">{order.deliveryAddressLine2}</span>
                ) : null}
                {order.deliveryLocationUrl ? (
                  <>
                    {' · '}
                    <a href={order.deliveryLocationUrl} rel="noreferrer" target="_blank">
                      Ver ubicación
                    </a>
                  </>
                ) : null}
              </dd>
            </div>
            {order.deliveryZone ? (
              <div>
                <dt>Zona</dt>
                <dd>{order.deliveryZone}</dd>
              </div>
            ) : null}
            <div>
              <dt>Entrega</dt>
              <dd>{formatDayLong(order.deliveryDate)}</dd>
            </div>
            {cycle ? (
              <div>
                <dt>Semana</dt>
                <dd>
                  {/* Enlazada a la lista filtrada por esa semana: desde un pedido, el resto de su
                      semana es la pregunta que sigue. */}
                  <Link className="underline" to={`/app/pedidos?cycleId=${cycle.id}`}>
                    {cycle.alias}
                  </Link>
                </dd>
              </div>
            ) : null}
            <div>
              <dt>Origen</dt>
              <dd>{sourceLabel(order.source)}</dd>
            </div>
            {order.dietaryInstructions.length > 0 ? (
              <div className="order-facts-wide">
                <dt>Comentario para la cocina</dt>
                <dd>{order.dietaryInstructions.join(' · ')}</dd>
              </div>
            ) : null}
            {order.deliveryDayText ? (
              <div>
                <dt>Zona</dt>
                <dd>{order.deliveryDayText}</dd>
              </div>
            ) : null}
            {order.deliveryTimeSlot ? (
              <div>
                <dt>Franja horaria</dt>
                <dd>{order.deliveryTimeSlot}</dd>
              </div>
            ) : null}
            {order.notes ? (
              <div className="order-facts-wide">
                <dt>Notas</dt>
                <dd>{order.notes}</dd>
              </div>
            ) : null}
          </dl>

          <DeliveryMap
            address={order.deliveryAddress}
            latitude={order.deliveryLatitude}
            locationUrl={order.deliveryLocationUrl}
            longitude={order.deliveryLongitude}
          />
        </div>

        <div className="order-page-columns">
          {/* El mensaje con que se confirma el pedido por WhatsApp, listo para copiar. */}
          <ConfirmationMessageCard
            canUseHera={profile.permissions.includes('ai.use')}
            order={order}
          />
          <div className="grid gap-3">
            <h2 className="text-sm font-bold text-forest">Ítems</h2>
            {order.items.map((item) => (
              <article className="operation-card" key={item.id}>
                <div className="flex items-center justify-between gap-3">
                  <strong>
                    {item.productName} {item.variantName} × {item.quantityUnits}
                    {item.stockLot ? ` · stock de ${item.stockLot.cycleAlias}` : ''}
                  </strong>
                  <span>{formatMoney(item.totalMinor, order.currency)}</span>
                </div>
                {/* Del stock: la etiqueta con el nombre de quien la compra (2026-11-28). */}
                {item.stockLot ? (
                  <label className="label-switch mt-1">
                    <input
                      checked={item.stockLot.nameLabel !== false}
                      disabled={!canEdit}
                      onChange={(event) => void setNameLabel(item.id, event.target.checked)}
                      type="checkbox"
                    />
                    Etiqueta con el nombre de {order.customer.displayName}
                  </label>
                ) : null}
                {/* Uno por línea: cinco platos separados por comas se leen como una frase larga, y lo
                    que hace falta es contarlos y ubicar uno. */}
                {item.dishSelections.length > 0 ? (
                  <ul className="dish-selections mt-1">
                    {pickedDishes(item).map((dish, index) => (
                      <li key={`${dishLabel(dish)}-${String(index)}`}>{dishLabel(dish)}</li>
                    ))}
                  </ul>
                ) : null}
              </article>
            ))}
            <p className="text-right font-semibold">
              {formatMoney(order.totalMinor, order.currency)}
            </p>
            <dl className="order-payment">
              <div>
                <dt>Medio de pago</dt>
                <dd>{paymentMethodLabel(order.paymentExpectation, paymentMethods)}</dd>
              </div>
              <div>
                <dt>Estado</dt>
                <dd>
                  <span className={`order-payment-status is-${payment.tone}`}>{payment.label}</span>
                  {payment.hint ? <small>{payment.hint}</small> : null}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {cancelOpen && order ? (
          <CancelOrderDialog
            cooked={COOKED.includes(order.status)}
            onCancel={() => setCancelOpen(false)}
            orderId={order.id}
            onConfirm={cancelOrder}
            orderNumber={order.customer.displayName}
          />
        ) : null}

        {confirmToStock ? (
          <ConfirmDialog
            confirmLabel="Pasar a stock"
            detail="Sus menús quedan en el stock de períodos anteriores, para venderse desde Nuevo pedido. Usalo si el pedido ya estaba cocinado cuando se canceló."
            onCancel={() => setConfirmToStock(false)}
            onConfirm={sendToStock}
            title="¿Pasar sus menús a stock?"
          />
        ) : null}

        {/* Lo que se consulta o se usa de vez en cuando: abajo, sin empujar lo de todos los días. */}
        <footer className="order-page-footer">
          <div className="grid gap-2 content-start">
            <h2 className="text-sm font-bold text-forest">Historial de estado</h2>
            {history.map((entry) => {
              const actor = historyActor(entry);
              return (
                <p className="text-sm text-ink-muted" key={entry.id}>
                  {formatMoment(entry.createdAt)} · {statusLabel(entry.fromStatus)} →{' '}
                  {orderStatusLabel(entry.toStatus)}
                  {/* Quién y cuándo: lo que hace que un cambio se pueda atribuir sin ir a la auditoría. */}
                  {actor ? ` · por ${actor}` : ''}
                  {entry.reason ? ` · ${entry.reason}` : ''}
                </p>
              );
            })}
            {history.length === 0 ? <p className="text-sm text-ink-muted">Sin registros.</p> : null}
          </div>
          {revisions.length > 0 ? (
            <div className="grid gap-2 content-start">
              <h2 className="text-sm font-bold text-forest">Historial de ediciones</h2>
              {revisions.map((revision) => (
                <p className="text-sm text-ink-muted" key={revision.id}>
                  {formatMoment(revision.createdAt)} · revisión #{revision.revision} ·{' '}
                  {historyActor(revision) ? `por ${historyActor(revision) ?? ''} · ` : ''}
                  {revision.reason}
                </p>
              ))}
            </div>
          ) : null}
          <div className="order-page-footer-actions">
            {/* Cargado a nombre de otro (un "nn", un stock): pasa al cliente real sin rehacerlo. */}
            {canEdit && order.status !== 'CANCELLED' ? (
              <button
                className="button button-secondary"
                onClick={() => setChangingCustomer(true)}
                type="button"
              >
                Cambiar cliente
              </button>
            ) : null}
            {/* Cargado en la ciudad que no era: se mueve con número, precio y día de la otra. */}
            {canEdit && ['DRAFT', 'CONFIRMED', 'READY'].includes(order.status) ? (
              <button
                className="button button-secondary"
                onClick={() => setMoving(true)}
                type="button"
              >
                Mover a otra ciudad
              </button>
            ) : null}
            {/* Cayó en un período que no era (2026-11-30: a cualquiera, no sólo al anterior). */}
            {canEdit && ['DRAFT', 'CONFIRMED', 'READY'].includes(order.status) ? (
              <button
                className="button button-secondary"
                onClick={() => setMovingPeriod(true)}
                type="button"
              >
                Mover a otro período
              </button>
            ) : null}
          </div>
        </footer>
      </section>
      {changingCustomer && order ? (
        <ChangeCustomerDialog
          canCreateCustomer={profile.permissions.includes('customers.create')}
          currentCustomerId={order.customer.id}
          onChanged={() => {
            setChangingCustomer(false);
            showToast('Cliente cambiado.');
            void load();
          }}
          onClose={() => setChangingCustomer(false)}
          onSentToStock={() => {
            setChangingCustomer(false);
            showToast('Pedido enviado a stock. Sus menús están en Stock disponible.');
            void load();
          }}
          orderId={order.id}
          stock={order.status === 'CONFIRMED' && canCancel ? { paid: order.paidAt !== null } : null}
        />
      ) : null}
      {movingPeriod && order ? (
        <MovePeriodDialog
          canReopen={profile.permissions.includes('production.generate')}
          currency={order.currency}
          menuId={order.menuId}
          onClose={() => setMovingPeriod(false)}
          onMoved={(cycleAlias) => {
            setMovingPeriod(false);
            showToast(`Pedido movido a ${cycleAlias}.`);
            void load();
          }}
          operatingSiteId={order.operatingSiteId ?? null}
          orderId={order.id}
        />
      ) : null}
      {moving && order ? (
        <MoveSiteDialog
          onClose={() => setMoving(false)}
          onMoved={() => {
            setMoving(false);
            showToast('Pedido movido a la otra ciudad.');
            void load();
          }}
          target={{
            currency: order.currency,
            currentSiteName: order.operatingSiteName,
            kind: 'order',
            orderId: order.id,
          }}
        />
      ) : null}
    </DashboardShell>
  );
}
