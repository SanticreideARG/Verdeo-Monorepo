import { dishLabel, pickedDishes, type KitchenSummary } from './operations.js';

/**
 * Los Especiales de Cocina como texto para pegar en WhatsApp (pedido 2026-11-18).
 *
 * Copiar la lista de la pantalla traía la sangría de las viñetas: cada plato llegaba a WhatsApp con
 * espacios adelante. Esto arma el texto como lo pide cocina, sin nada adelante: de título el tamaño
 * y el cliente, un plato por renglón y un renglón en blanco antes del siguiente.
 */
export function specialsText(
  custom: KitchenSummary['custom'],
  namedStock: NonNullable<KitchenSummary['namedStock']> = [],
): string {
  // Del stock con nombre (2026-11-30): de título lo mismo, y abajo de qué stock es.
  const fromStock = namedStock.map((item) =>
    [
      `${item.variantName} ${item.customerDisplayName}${
        item.quantityUnits > 1 ? ` × ${String(item.quantityUnits)}` : ''
      }`.trim(),
      `${item.familyName} · stock ${item.stockLabel} (ya cocinado)`,
      ...(item.dietaryInstructions.length ? [item.dietaryInstructions.join(' · ')] : []),
    ].join('\n'),
  );
  return [...customText(custom), ...fromStock].join('\n\n');
}

function customText(custom: KitchenSummary['custom']): string[] {
  return custom.map((item) =>
    [
      `${item.variantName} ${item.customerDisplayName}${
        item.quantityUnits > 1 ? ` × ${String(item.quantityUnits)}` : ''
      }`.trim(),
      ...pickedDishes(item).map(dishLabel),
      ...(item.dietaryInstructions.length ? [item.dietaryInstructions.join(' · ')] : []),
    ].join('\n'),
  );
}
