import { useEffect, useMemo, useState } from 'react';

import { apiRequest } from '../lib/api.js';
import { formatDay, formatDayLong } from '../lib/dates.js';
import { cycleStatusIn, errorMessage, formatMoney, type WeeklyMenu } from '../lib/operations.js';

type Preview =
  | { closed: true; cycleAlias: string; cycleId: string; periodsBack: number }
  | {
      closed: false;
      cycleAlias: string;
      deliveryDate: string;
      periodsBack: number;
      previousDeliveryDate: string;
      previousTotalMinor: number;
      totalMinor: number;
    };

interface PeriodChoice {
  alias: string;
  closeAt: string;
  id: string;
  openAt: string;
  /** A cuántos períodos del actual: 1 el anterior; negativo, hacia adelante. */
  offset: number;
  status: string;
}

/** Más de dos períodos hacia atrás: se avisa antes de mover (pedido del 2026-11-30). */
export const FAR_BACK = 2;

/** "1 período atrás", "3 períodos atrás", "el siguiente". */
function offsetLabel(offset: number): string {
  if (offset === 1) return 'el anterior';
  if (offset === -1) return 'el siguiente';
  return offset > 0 ? `${String(offset)} períodos atrás` : `${String(-offset)} períodos adelante`;
}

/**
 * Los períodos a los que se puede llevar un pedido: los que tienen menú para su ciudad (el propio
 * o el general), sin el suyo, del más reciente al más viejo, con a cuántos queda cada uno.
 */
export function periodChoices(
  menus: readonly WeeklyMenu[],
  currentMenuId: string,
  operatingSiteId: string | null,
): PeriodChoice[] {
  const current = menus.find((menu) => menu.id === currentMenuId)?.cycle.id ?? null;
  const byId = new Map<string, Omit<PeriodChoice, 'offset'>>();
  for (const menu of menus) {
    if (menu.operatingSiteId !== null && menu.operatingSiteId !== operatingSiteId) continue;
    if (byId.has(menu.cycle.id)) continue;
    const dates = menu.cycle.week ?? menu.cycle;
    byId.set(menu.cycle.id, {
      alias: menu.cycle.alias,
      closeAt: dates.closeAt,
      id: menu.cycle.id,
      openAt: dates.openAt,
      status: cycleStatusIn(menu.cycle, operatingSiteId),
    });
  }
  const ordered = [...byId.values()].sort((left, right) => right.openAt.localeCompare(left.openAt));
  const at = ordered.findIndex((period) => period.id === current);
  return ordered
    .map((period, index) => ({ ...period, offset: at === -1 ? 0 : index - at }))
    .filter((period) => period.id !== current);
}

/**
 * Mover un pedido a otro período (2026-11-30). Reemplaza a "Mover al período anterior": se elige a
 * cuál, se ve qué cambia (día de reparto y precio) y recién ahí se mueve. Más de dos períodos atrás
 * lleva un aviso, y uno cerrado se ofrece reabrir a quien puede cerrar períodos.
 */
export function MovePeriodDialog({
  canReopen,
  currency,
  menuId,
  onClose,
  onMoved,
  operatingSiteId,
  orderId,
}: {
  canReopen: boolean;
  currency: string;
  menuId: string;
  onClose: () => void;
  onMoved: (cycleAlias: string) => void;
  operatingSiteId: string | null;
  orderId: string;
}) {
  const [menus, setMenus] = useState<WeeklyMenu[] | null>(null);
  const [cycleId, setCycleId] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    // Todas las ciudades: el pedido puede ser de otra que la elegida arriba.
    void apiRequest('/api/v1/menus', { headers: { 'x-verdeo-site': 'global' } }).then(
      async (response) => {
        if (!response.ok) {
          setMessage(await errorMessage(response));
          setMenus([]);
          return;
        }
        setMenus(((await response.json()) as { items: WeeklyMenu[] }).items);
      },
    );
  }, []);

  const choices = useMemo(
    () => (menus ? periodChoices(menus, menuId, operatingSiteId) : []),
    [menuId, menus, operatingSiteId],
  );
  const chosen = choices.find((period) => period.id === cycleId) ?? null;
  const farBack = (preview?.periodsBack ?? chosen?.offset ?? 0) > FAR_BACK;

  async function run(isPreview: boolean) {
    setMessage('');
    setWorking(true);
    const response = await apiRequest(`/api/v1/orders/${orderId}/period`, {
      body: JSON.stringify({ cycleId, preview: isPreview }),
      method: 'POST',
      notify: false,
    });
    setWorking(false);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const result = (await response.json()) as Preview;
    if (isPreview) setPreview(result);
    else onMoved(result.cycleAlias);
  }

  async function reopen() {
    if (!preview?.closed) return;
    setMessage('');
    setWorking(true);
    const response = await apiRequest(`/api/v1/production/${preview.cycleId}/closed`, {
      body: JSON.stringify({ closed: false }),
      // Se reabre sólo en la ciudad del pedido, sea o no la elegida arriba.
      ...(operatingSiteId ? { headers: { 'x-verdeo-site': operatingSiteId } } : {}),
      method: 'POST',
      notify: false,
    });
    setWorking(false);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    await run(true);
  }

  return (
    <div
      aria-label="Mover a otro período"
      aria-modal="true"
      className="modal-backdrop"
      role="dialog"
    >
      <div className="modal-panel grid gap-3">
        <h2 className="text-lg font-semibold text-forest">Mover a otro período</h2>
        <p className="text-sm text-ink-muted">
          Toma el menú, el precio y un día de reparto del período elegido. Mantiene número, cliente,
          domicilio y cobro.
        </p>

        {menus === null ? (
          <p className="text-sm text-ink-muted">Cargando períodos…</p>
        ) : choices.length === 0 ? (
          <p className="screen-notice">
            No hay otro período con menú para la ciudad de este pedido.
          </p>
        ) : (
          <label className="field">
            Período
            <select
              onChange={(event) => {
                setCycleId(event.target.value);
                setPreview(null);
                setMessage('');
              }}
              value={cycleId}
            >
              <option value="">Elegir</option>
              {choices.map((period) => (
                <option key={period.id} value={period.id}>
                  {period.alias} · {formatDay(period.openAt.slice(0, 10))} al{' '}
                  {formatDay(period.closeAt.slice(0, 10))}
                  {period.offset !== 0 ? ` · ${offsetLabel(period.offset)}` : ''}
                  {period.status === 'CLOSED' ? ' · cerrado' : ''}
                </option>
              ))}
            </select>
          </label>
        )}

        {farBack ? (
          <p className="screen-notice move-period-warning" role="alert">
            ⚠ {chosen?.alias ?? preview?.cycleAlias} queda{' '}
            {String(preview?.periodsBack ?? chosen?.offset)} períodos atrás. Mover un pedido tan
            atrás cambia semanas que ya se cocinaron, repartieron y cobraron: revisá que sea el
            período correcto.
          </p>
        ) : null}

        {preview?.closed ? (
          <p className="screen-notice" role="status">
            {preview.cycleAlias} está cerrado.{' '}
            {canReopen
              ? 'Si lo reabrís, sus pedidos vuelven a poder editarse.'
              : 'Pedile a quien cierra los períodos que lo reabra para mover el pedido.'}
          </p>
        ) : preview ? (
          <div className="move-site-preview" role="status">
            <ul>
              <li>
                Reparto: {formatDayLong(preview.previousDeliveryDate)} →{' '}
                {formatDayLong(preview.deliveryDate)}
              </li>
              <li>
                {preview.totalMinor === preview.previousTotalMinor
                  ? `El total queda igual (${formatMoney(preview.totalMinor, currency)}).`
                  : `Total: ${formatMoney(preview.previousTotalMinor, currency)} → ${formatMoney(preview.totalMinor, currency)}, el precio de ese período.`}
              </li>
            </ul>
          </div>
        ) : null}

        {message ? (
          <p className="screen-notice" role="alert">
            {message}
          </p>
        ) : null}

        <div className="form-actions justify-end">
          <button className="button button-secondary" onClick={onClose} type="button">
            Cancelar
          </button>
          {preview?.closed ? (
            canReopen ? (
              <button
                className="button button-primary"
                disabled={working}
                onClick={() => void reopen()}
                type="button"
              >
                {working ? 'Reabriendo…' : `Reabrir ${preview.cycleAlias}`}
              </button>
            ) : null
          ) : preview ? (
            <button
              className={farBack ? 'button button-danger' : 'button button-primary'}
              disabled={working}
              onClick={() => void run(false)}
              type="button"
            >
              {working ? 'Moviendo…' : farBack ? 'Mover igual' : 'Mover'}
            </button>
          ) : (
            <button
              className="button button-primary"
              disabled={working || !cycleId}
              onClick={() => void run(true)}
              type="button"
            >
              {working ? 'Calculando…' : 'Ver qué cambia'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
