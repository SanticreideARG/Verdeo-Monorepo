import { useEffect, useState } from 'react';

import { apiRequest } from '../lib/api.js';
import type { SurplusItem } from '../lib/operations.js';

/**
 * "Sale del stock" en la carga de pedidos (STOCK_PLAN.md, fase 2).
 *
 * Marcada, el pedido es una venta de oportunidad: a precio normal, descuenta de lo disponible del
 * período (el stock cargado en Cocina y lo que sobró de lo cocinado) y no vuelve a sumar a lo que
 * hay que cocinar. Desde ahí es un pedido como cualquiera: cuenta en ventas, va a su reparto, tiene
 * su etiqueta con cliente y entra a las rutas. El servidor rechaza pedir más de lo disponible.
 */
export function StockSaleOption({
  checked,
  cycleId,
  lotsCount = 0,
  onChange,
}: {
  checked: boolean;
  cycleId: string | null;
  /**
   * Cuántas viandas ya cocinadas hay para vender con este menú: lo enviado a stock y lo de
   * períodos anteriores (2026-11-14). Se eligen abajo, en "Ya cocinado"; sin esto, el aviso decía
   * que no había nada aunque hubiera.
   */
  lotsCount?: number;
  onChange: (checked: boolean) => void;
}) {
  const [available, setAvailable] = useState<SurplusItem[] | null>(null);

  useEffect(() => {
    if (!checked || !cycleId) return;
    let active = true;
    setAvailable(null);
    void apiRequest(`/api/v1/production/${cycleId}/surplus`, { notify: false })
      .then(async (response) => {
        if (!response.ok || !active) return;
        const report = (await response.json()) as { items: SurplusItem[] };
        if (active) setAvailable(report.items.filter((item) => item.disponible > 0));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [checked, cycleId]);

  return (
    <div
      className="stock-sale field-wide"
      data-tip="Se vende de lo ya cocinado, a precio normal, y descuenta de lo disponible."
    >
      <label className="stock-sale-toggle">
        <input
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          type="checkbox"
        />
        <span>
          <strong>Sale del stock</strong>
          <small data-tip-inline>
            Se vende de lo que ya está cocinado, a precio normal, y descuenta de lo disponible.
          </small>
        </span>
      </label>
      {checked ? (
        available === null ? (
          <p className="stock-sale-list">Mirando qué hay disponible…</p>
        ) : available.length === 0 ? (
          <p className="stock-sale-list stock-sale-empty">
            {lotsCount > 0
              ? `No hay stock del período cargado en Cocina. Lo enviado a stock y lo de períodos anteriores (${String(lotsCount)} ${lotsCount === 1 ? 'vianda' : 'viandas'}) se elige abajo, en "Ya cocinado".`
              : 'No hay stock para vender con este menú: ni el del período, que se carga en Cocina, ni pedidos enviados a stock.'}
          </p>
        ) : (
          <p className="stock-sale-list">
            Disponible:{' '}
            {available
              .map((item) => `${item.familyName} ${item.variantName}: ${String(item.disponible)}`)
              .join(' · ')}
          </p>
        )
      ) : null}
    </div>
  );
}
