import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { OrderEditForm } from './OrderEditForm.js';
import { apiRequest } from '../lib/api.js';
import { errorMessage, orderStatusLabel, type OrderSummary } from '../lib/operations.js';

/**
 * "Editar" desde el menú ⋯ de Pedidos, en un modal (2026-12-08).
 *
 * Antes llevaba a la ficha del pedido con la edición abierta: otra pantalla, y al volver la lista
 * arrancaba de nuevo. Acá se edita encima de la lista y al guardar se vuelve a ella. Trae el pedido
 * entero porque la lista puede no tener todo lo que el formulario muestra. Escape cierra; un clic
 * afuera no, para no perder lo escrito por un clic de más.
 */
export function OrderEditDialog({
  onClose,
  onSaved,
  orderId,
}: {
  onClose: () => void;
  onSaved: () => void;
  orderId: string;
}) {
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    void apiRequest(`/api/v1/orders/${orderId}`)
      .then(async (response) => {
        if (!active) return;
        if (!response.ok) {
          setMessage(await errorMessage(response));
          return;
        }
        setOrder((await response.json()) as OrderSummary);
      })
      .catch(() => {
        if (active) setMessage('No pudimos abrir el pedido. Revisá la conexión.');
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose();
    }
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div
      aria-label={order ? `Editar el pedido de ${order.customer.displayName}` : 'Editar pedido'}
      aria-modal="true"
      className="modal-backdrop intake-modal"
      role="dialog"
    >
      <div className="intake-modal-panel order-edit-modal">
        <header className="intake-modal-head">
          <div>
            <h2>{order ? order.customer.displayName : 'Editar pedido'}</h2>
            {order ? (
              <small>
                Pedido {order.publicNumber} · {orderStatusLabel(order.status)} ·{' '}
                <Link to={`/app/pedidos/${order.id}`}>Ver la ficha</Link>
              </small>
            ) : null}
          </div>
          <button className="button button-secondary" onClick={onClose} type="button">
            Cerrar
          </button>
        </header>
        {message ? (
          <p className="screen-notice m-6" role="alert">
            {message}
          </p>
        ) : order ? (
          <OrderEditForm
            className="order-edit-modal-form"
            onCancel={onClose}
            onSaved={onSaved}
            order={order}
          />
        ) : (
          <p className="order-edit-modal-loading">Abriendo el pedido…</p>
        )}
      </div>
    </div>
  );
}
