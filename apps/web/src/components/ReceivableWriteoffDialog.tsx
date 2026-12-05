import { useEffect, useState } from 'react';

import { apiRequest } from '../lib/api.js';
import { errorMessage, formatMoney } from '../lib/operations.js';

export interface WriteoffReason {
  active: boolean;
  id: string;
  label: string;
  sortOrder: number;
}

/** Qué se da de baja: pedidos sueltos, un cliente, un período, o todo hasta un período. */
export interface WriteoffScope {
  customerId?: string;
  cycleId?: string;
  orderIds?: string[];
  /** Lo que se lee en el diálogo: "el pedido de Ana del 7/10", "todo Octubre 2". */
  title: string;
  upToCycleId?: string;
}

interface Preview {
  customers: number;
  orders: number;
  totalMinor: number;
}

function scopeBody(scope: WriteoffScope) {
  return {
    ...(scope.orderIds ? { orderIds: scope.orderIds } : {}),
    ...(scope.customerId ? { customerId: scope.customerId } : {}),
    ...(scope.cycleId ? { cycleId: scope.cycleId } : {}),
    ...(scope.upToCycleId ? { upToCycleId: scope.upToCycleId } : {}),
  };
}

/**
 * Dar de baja una deuda (NO_COBRADOS_PLAN.md §3.2): deja de figurar como no cobrada sin tocar el
 * pedido. Antes de confirmar cuenta cuántos pedidos, clientes y cuánta plata alcanza, y pide el
 * motivo. Se puede volver atrás desde "Dados de baja".
 */
export function ReceivableWriteoffDialog({
  onCancel,
  onDone,
  reasons,
  scope,
}: {
  onCancel: () => void;
  onDone: (result: Preview) => void;
  reasons: readonly WriteoffReason[];
  scope: WriteoffScope;
}) {
  const [reasonId, setReasonId] = useState(reasons[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');

  const firstReason = reasons[0]?.id ?? '';

  // La cuenta de lo que alcanza: no depende del motivo ni de la nota, se pide al abrir.
  useEffect(() => {
    if (!firstReason) return;
    let cancelled = false;
    void apiRequest('/api/v1/receivables/write-offs', {
      body: JSON.stringify({ ...scopeBody(scope), preview: true, reasonId: firstReason }),
      method: 'POST',
      notify: false,
    }).then(async (response) => {
      if (cancelled) return;
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      setPreview((await response.json()) as Preview);
    });
    return () => {
      cancelled = true;
    };
  }, [firstReason, scope]);

  async function confirm() {
    setWorking(true);
    setMessage('');
    const response = await apiRequest('/api/v1/receivables/write-offs', {
      body: JSON.stringify({
        ...scopeBody(scope),
        ...(note.trim() ? { note: note.trim() } : {}),
        reasonId,
      }),
      method: 'POST',
      notify: false,
    });
    setWorking(false);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    onDone((await response.json()) as Preview);
  }

  return (
    <div
      aria-labelledby="writeoff-title"
      aria-modal="true"
      className="modal-backdrop"
      role="dialog"
    >
      <div className="modal-panel">
        <h2 className="text-xl font-semibold text-forest" id="writeoff-title">
          Dar de baja {scope.title}
        </h2>
        <p className="mt-2 text-sm text-ink-muted">
          Deja de figurar como no cobrado. El pedido no cambia: ni el total, ni el medio de pago, ni
          lo cobrado del período. Se puede volver atrás desde &quot;Dados de baja&quot;.
        </p>
        {preview ? (
          <p className="writeoff-preview mt-3">
            {preview.orders === 0 ? (
              'No hay nada pendiente que dar de baja.'
            ) : (
              <>
                <strong>{formatMoney(preview.totalMinor, 'ARS')}</strong> ·{' '}
                {preview.orders === 1 ? '1 pedido' : `${String(preview.orders)} pedidos`} ·{' '}
                {preview.customers === 1 ? '1 cliente' : `${String(preview.customers)} clientes`}
              </>
            )}
          </p>
        ) : (
          <p className="mt-3 text-sm text-ink-muted">Contando…</p>
        )}
        <label className="field mt-4">
          Motivo
          <select onChange={(event) => setReasonId(event.target.value)} value={reasonId}>
            {reasons.map((reason) => (
              <option key={reason.id} value={reason.id}>
                {reason.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field mt-3">
          Nota (opcional)
          <input
            maxLength={500}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Ej. pedidos cargados para probar el sistema"
            value={note}
          />
        </label>
        {message ? (
          <p className="screen-notice mt-3" role="alert">
            {message}
          </p>
        ) : null}
        <div className="form-actions mt-5">
          <button
            className="button button-primary"
            disabled={working || !reasonId || !preview || preview.orders === 0}
            onClick={() => void confirm()}
            type="button"
          >
            {working ? 'Dando de baja…' : 'Dar de baja'}
          </button>
          <button className="button button-secondary" onClick={onCancel} type="button">
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
