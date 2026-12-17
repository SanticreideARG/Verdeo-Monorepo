import { useEffect, useState, type FormEvent } from 'react';

import { DateInput } from './DateInputs.js';
import { DeliveryMap } from './DeliveryMap.js';
import { DeliveryDayPicker, useDeliveryOptions } from './DeliveryDayPicker.js';
import {
  OrderItemsEditor,
  itemsFromOrder,
  toItemPayload,
  type EditableItem,
} from './OrderItemsEditor.js';
import { apiRequest, storedOperatingSiteId } from '../lib/api.js';
import {
  errorMessage,
  type MenuOffering,
  type OrderSummary,
  type WeeklyMenu,
} from '../lib/operations.js';
import {
  isNoChargeChoice,
  paymentOptions,
  paymentSelectValue,
  usePaymentMethods,
} from '../lib/paymentMethods.js';
import { lotsForMenu, type StockLot } from '../lib/stockLots.js';
import { showToast } from '../lib/toast.js';
import { useOrderFormSettings } from '../lib/useOrderFormSettings.js';

function formText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
}

/**
 * Editar un pedido: dirección, entrega, pago, notas e ítems. Todo lo que un PATCH puede cambiar.
 *
 * Vivía dentro de la ficha del pedido; desde el 2026-12-08 es un componente aparte porque también
 * se abre en un modal desde el menú ⋯ de la lista, sin pasar por la ficha.
 *
 * Los ítems se editan en borradores y confirmados; de READY en adelante el backend lo rechaza,
 * porque a esa altura la cocina ya produjo contra esa composición.
 */
export function OrderEditForm({
  className = 'operation-card mt-6 max-w-xl',
  onCancel,
  onSaved,
  order,
}: {
  className?: string;
  /** Con esto aparece "Cancelar" al lado de "Guardar cambios". */
  onCancel?: (() => void) | undefined;
  onSaved: () => void;
  order: OrderSummary;
}) {
  const paymentMethods = usePaymentMethods();
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  /*
   * El día de reparto en la edición: uno de los de la ciudad para el menú del pedido, u "otra
   * fecha" para un caso puntual (alguien que no está ese día).
   */
  const deliveryChoices = useDeliveryOptions(order.menuId ?? null);
  const [editDeliveryDate, setEditDeliveryDate] = useState<string | null>(null);
  const [otherDate, setOtherDate] = useState(false);
  /*
   * Los ítems se editan como estado y no como campos del formulario: son una lista de largo
   * variable con una sublista de platos adentro, que en `FormData` habría que serializar a mano y
   * volver a parsear.
   *
   * Las variedades salen del menú del propio pedido y no del de esta semana: un pedido de una
   * semana ya cerrada se sigue editando contra lo que esa semana ofrecía.
   */
  const [items, setItems] = useState<EditableItem[]>(() => itemsFromOrder(order));
  const [offerings, setOfferings] = useState<MenuOffering[]>([]);
  const [lots, setLots] = useState<StockLot[]>([]);
  const [pricing, setPricing] = useState<WeeklyMenu['intuitivoPricing']>({
    extraDishMinor: 0,
    factorBasisPoints: 10_000,
    mode: 'proporcional',
    roundingMinor: 50_000,
  });
  /*
   * Si se piden indicaciones alimentarias. Apagado saca el campo del formulario, no el dato: un
   * pedido viejo que las tiene las sigue mostrando, porque eso fue lo que pasó.
   */
  const { dietaryInstructionsEnabled } = useOrderFormSettings({ siteId: storedOperatingSiteId() });

  useEffect(() => {
    setItems(itemsFromOrder(order));
    setEditDeliveryDate(null);
    setOtherDate(false);
    setMessage('');
  }, [order.id]);

  // El menú del pedido, para saber qué variedades se pueden elegir. Falla en silencio a propósito:
  // sin él se sigue editando todo lo demás, sólo que no los ítems.
  useEffect(() => {
    let active = true;
    void apiRequest('/api/v1/menus')
      .then(async (response) => {
        if (!response.ok || !active) return;
        const menus = ((await response.json()) as { items: WeeklyMenu[] }).items;
        const menu = menus.find((candidate) => candidate.id === order.menuId);
        if (!active) return;
        setOfferings(menu?.offerings ?? []);
        if (menu) setPricing(menu.intuitivoPricing);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [order.menuId]);

  // De READY en adelante el servidor rechaza cambios en lo que se cocina.
  const compositionEditable = order.status === 'DRAFT' || order.status === 'CONFIRMED';

  /*
   * El stock de la ciudad del pedido (2026-12-17): a quien ya encargó se le vende además algo ya
   * cocinado, y había que cargar todo de nuevo. Se piden también los lotes agotados: uno puede
   * estarlo por lo que lleva este mismo pedido.
   */
  useEffect(() => {
    if (!compositionEditable) return;
    let active = true;
    const city = order.operatingSiteId ? `?ciudad=${order.operatingSiteId}` : '';
    void apiRequest(`/api/v1/stock-lots${city}`, { notify: false })
      .then(async (response) => {
        if (response.ok && active)
          setLots(((await response.json()) as { items: StockLot[] }).items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [compositionEditable, order.id, order.operatingSiteId]);

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // Un solo comentario para la cocina, como en la carga. Se manda sólo si cambió: el servidor
    // traba lo que se cocina cuando el pedido pasa a producción, y la dirección tiene que poder
    // seguir cambiando hasta el reparto.
    const comment = formText(form, 'dietaryInstructions').trim().replace(/\s+/g, ' ');
    const dietaryInstructions = comment ? [comment] : [];
    const commentChanged =
      form.has('dietaryInstructions') &&
      JSON.stringify(dietaryInstructions) !==
        JSON.stringify(
          order.dietaryInstructions.length > 0 ? [order.dietaryInstructions.join(' · ')] : [],
        );
    const notes = formText(form, 'notes').trim();
    if (isNoChargeChoice(formText(form, 'paymentExpectation'), paymentMethods) && !notes) {
      setMessage('Escribí en Notas el motivo del pedido sin pago.');
      return;
    }
    const locationUrl = formText(form, 'deliveryLocationUrl').trim();
    // Los ítems se mandan sólo si alguno cambió: un PATCH que los reenvía iguales igual dispara la
    // reescritura y la revisión auditada, y ensucia el historial con cambios que no lo son.
    const itemsChanged = JSON.stringify(items) !== JSON.stringify(itemsFromOrder(order));
    if (itemsChanged) {
      if (items.length === 0) {
        setMessage('El pedido tiene que llevar al menos un ítem.');
        return;
      }
      // Un Intuitivo lleva los platos que haga falta, sin máximo (2026-11-17) ni mínimo del tamaño
      // (2026-12-16): sólo no puede quedar vacío.
      const incomplete = items.find(
        (item) =>
          !item.offeringId ||
          (item.selectedDishes.length === 0 &&
            !item.stockLotId &&
            offerings.some((offering) => offering.id === item.offeringId && offering.composable)),
      );
      if (incomplete) {
        setMessage(
          incomplete.offeringId
            ? 'Hay un Menú especial sin platos elegidos.'
            : 'Hay un ítem sin variedad elegida.',
        );
        return;
      }
    }

    setMessage('');
    setSaving(true);
    const response = await apiRequest(`/api/v1/orders/${order.id}`, {
      body: JSON.stringify({
        deliveryAddress: formText(form, 'deliveryAddress').trim(),
        deliveryAddressLine2: formText(form, 'deliveryAddressLine2').trim() || null,
        deliveryDate: formText(form, 'deliveryDate'),
        deliveryLocationUrl: locationUrl ? locationUrl : null,
        ...(commentChanged ? { dietaryInstructions } : {}),
        ...(itemsChanged ? { items: toItemPayload(items, offerings) } : {}),
        notes: notes ? notes : null,
        deliveryDayText: formText(form, 'deliveryDayText').trim() || null,
        deliveryTimeSlot: formText(form, 'deliveryTimeSlot').trim() || null,
        paymentExpectation: formText(form, 'paymentExpectation').trim(),
        // El motivo es opcional: pedirlo obligatorio no producía mejores motivos, frenaba la
        // edición del pedido, que es lo que de verdad hay que poder hacer.
        ...(formText(form, 'reason').trim() ? { reason: formText(form, 'reason').trim() } : {}),
      }),
      method: 'PATCH',
    }).catch(() => null);
    setSaving(false);
    if (!response) {
      setMessage('No pudimos guardar. Revisá la conexión.');
      return;
    }
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    showToast('Pedido actualizado.');
    onSaved();
  }

  return (
    <form className={`${className} order-edit-layout`} onSubmit={(event) => void saveEdit(event)}>
      {/*
       * El mapa a la vista desde que se abre (2026-12-08): es lo primero que se mira al editar —si
       * la dirección cae donde tiene que caer—, y en la ficha quedaba abajo de todo. En pantalla
       * ancha a la derecha y fijo al bajar; en el teléfono, arriba de los campos.
       */}
      <aside className="order-edit-map">
        <DeliveryMap
          address={order.deliveryAddress}
          latitude={order.deliveryLatitude}
          locationUrl={order.deliveryLocationUrl}
          longitude={order.deliveryLongitude}
        />
      </aside>
      <div className="order-edit-fields">
        {message ? (
          <p className="screen-notice mb-4" role="alert">
            {message}
          </p>
        ) : null}
        <div className="form-grid">
          <label className="field field-wide">
            Dirección, línea 1
            <input
              defaultValue={order.deliveryAddress}
              minLength={4}
              name="deliveryAddress"
              placeholder="Calle, número y ciudad"
              required
            />
            <small className="field-hint">
              Sólo calle, número y ciudad: es lo que se busca en el mapa.
            </small>
          </label>
          <label className="field field-wide">
            Dirección, línea 2
            <input
              defaultValue={order.deliveryAddressLine2 ?? ''}
              maxLength={300}
              name="deliveryAddressLine2"
              placeholder="Piso, depto, timbre, barrio, detalles"
            />
            <small className="field-hint">No se busca en el mapa: es para quien reparte.</small>
          </label>
          {deliveryChoices.options.length > 1 && !otherDate ? (
            <div className="field field-wide">
              <DeliveryDayPicker
                label="Entrega"
                onChange={setEditDeliveryDate}
                options={deliveryChoices.options}
                value={editDeliveryDate ?? order.deliveryDate}
              />
              <input
                name="deliveryDate"
                type="hidden"
                value={editDeliveryDate ?? order.deliveryDate}
              />
              <button
                className="locate-retry-open"
                onClick={() => setOtherDate(true)}
                type="button"
              >
                Otra fecha
              </button>
            </div>
          ) : (
            <label className="field">
              Entrega
              <DateInput defaultValue={order.deliveryDate} name="deliveryDate" required />
            </label>
          )}
          <label className="field">
            Medio de pago
            {paymentMethods.length > 0 ? (
              <select
                defaultValue={paymentSelectValue(order.paymentExpectation, paymentMethods)}
                key={paymentMethods.length}
                name="paymentExpectation"
                required
              >
                {paymentOptions(
                  paymentSelectValue(order.paymentExpectation, paymentMethods),
                  paymentMethods,
                ).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <input defaultValue={order.paymentExpectation} name="paymentExpectation" required />
            )}
          </label>
          <label className="field field-wide">
            Enlace de ubicación
            <input defaultValue={order.deliveryLocationUrl ?? ''} name="deliveryLocationUrl" />
          </label>
          {compositionEditable &&
          (dietaryInstructionsEnabled || order.dietaryInstructions.length > 0) ? (
            <label className="field field-wide">
              Comentario para la cocina
              <textarea
                defaultValue={order.dietaryInstructions.join(' · ')}
                maxLength={200}
                name="dietaryInstructions"
                placeholder="Una sola nota para este pedido"
                rows={2}
              />
            </label>
          ) : null}
          <label className="field">
            Zona
            <input
              defaultValue={order.deliveryDayText ?? ''}
              maxLength={80}
              name="deliveryDayText"
              placeholder="Ej. Centro"
            />
          </label>
          <label className="field">
            Franja horaria
            <input
              defaultValue={order.deliveryTimeSlot ?? ''}
              maxLength={80}
              name="deliveryTimeSlot"
              placeholder="Ej. 9 a 12 hs"
            />
          </label>
          <label className="field field-wide">
            Notas
            <textarea defaultValue={order.notes ?? ''} name="notes" rows={2} />
          </label>
          <label className="field field-wide">
            Motivo del cambio
            <input maxLength={500} name="reason" placeholder="Opcional" />
          </label>
        </div>

        {/*
         * Los ítems son lo que más cambia —alguien pide dos y quiere tres, o cambia la variedad el día
         * antes—. Se editan en borradores y confirmados; de READY en adelante el backend lo rechaza,
         * así que acá no se ofrece.
         */}
        {compositionEditable ? (
          <section className="mt-6">
            <h3 className="text-sm font-bold text-forest">Ítems</h3>
            {offerings.length === 0 ? (
              <p className="mt-2 text-sm text-ink-muted">
                No pudimos cargar las variedades de la semana de este pedido, así que los ítems no
                se pueden editar acá.
              </p>
            ) : (
              <OrderItemsEditor
                items={items}
                offerings={offerings}
                onChange={setItems}
                pricing={pricing}
                savedItems={itemsFromOrder(order)}
                stockLots={lotsForMenu(lots, offerings, true)}
              />
            )}
          </section>
        ) : (
          <p className="mt-4 text-sm text-ink-muted">
            El pedido ya pasó a producción: los platos y el comentario para la cocina quedan fijos.
            La dirección, la entrega, el pago y las notas se pueden cambiar hasta el reparto.
          </p>
        )}

        <div className="form-actions mt-4">
          <button className="button button-primary" disabled={saving} type="submit">
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
          {onCancel ? (
            <button className="button button-secondary" onClick={onCancel} type="button">
              Cancelar
            </button>
          ) : null}
        </div>
      </div>
    </form>
  );
}
