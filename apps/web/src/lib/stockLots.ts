/**
 * El stock de períodos anteriores en la carga de pedidos (STOCK_LOTS_PLAN.md): qué lotes se pueden
 * vender con el menú elegido y cómo viajan en el pedido.
 */
import type { MenuOffering } from './operations.js';

export interface StockLot {
  available: number;
  cycleAlias: string;
  /** Los platos de un Intuitivo cancelado que pasó a stock; vacío en una variedad fija. */
  dishes: { dishName: string; familyName: string | null; slot: number | null }[];
  expired: boolean;
  expiresAt: string;
  familyName: string;
  id: string;
  /** El nombre de un Intuitivo cargado a mano (2026-10-27); null en los demás. */
  notes?: string | null;
  operatingSiteId: string;
  operatingSiteName: string;
  quantityUnits: number;
  soldUnits: number;
  variantName: string;
  writtenOffUnits: number;
}

/** Lo elegido del stock: de qué lote y cuántas. */
export type StockPicks = ReadonlyMap<string, number>;

const familyKey = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es-AR')
    .replace(/^menu\s+/, '')
    .replace(/[^a-z0-9]/g, '');
const sizeKey = (value: string) => /\d+/.exec(value)?.[0] ?? value.trim();

/**
 * Los lotes que se pueden vender con este menú, con la opción del menú a la que corresponden (de
 * ahí sale el precio, el normal de esta semana). Un lote de una variedad que este menú no tiene no
 * se puede vender con él.
 */
export function lotsForMenu(
  lots: readonly StockLot[],
  offerings: readonly MenuOffering[],
  /** Al editar: también los agotados, porque pueden estarlo por el propio pedido. */
  includeSoldOut = false,
): (StockLot & { offeringId: string })[] {
  return lots.flatMap((lot) => {
    // Un Intuitivo del stock se vende con el Intuitivo de este menú, del mismo tamaño.
    const intuitivo = lot.dishes.length > 0;
    const offering = offerings.find(
      (candidate) =>
        (intuitivo
          ? candidate.composable
          : !candidate.composable &&
            familyKey(candidate.familyName) === familyKey(lot.familyName)) &&
        sizeKey(candidate.variantName) === sizeKey(lot.variantName),
    );
    return offering && (lot.available > 0 || includeSoldOut) && !lot.expired
      ? [{ ...lot, offeringId: offering.id }]
      : [];
  });
}

/**
 * La opción del menú para una variedad del stock del período ("Keto" "400"), con la misma
 * comparación que los lotes: el stock se nombra como se cocinó y el menú puede decir "Menú Keto".
 */
export function offeringForStock(
  offerings: readonly MenuOffering[],
  familyName: string,
  variantName: string,
): MenuOffering | undefined {
  return offerings.find(
    (offering) =>
      !offering.composable &&
      familyKey(offering.familyName) === familyKey(familyName) &&
      sizeKey(offering.variantName) === sizeKey(variantName),
  );
}

/**
 * Lo que queda de cada lote mientras se edita un pedido: lo que el pedido ya llevaba de ese lote
 * figura como vendido, pero al sacarlo del pedido se puede volver a poner.
 */
export function lotsWhileEditing<Lot extends StockLot>(
  lots: readonly Lot[],
  saved: readonly { quantityUnits: number; stockLotId?: string | null | undefined }[],
  current: readonly { quantityUnits: number; stockLotId?: string | null | undefined }[],
): (Lot & { limit: number; remaining: number })[] {
  const units = (items: typeof saved, lotId: string) =>
    items.reduce((sum, item) => sum + (item.stockLotId === lotId ? item.quantityUnits : 0), 0);
  return lots.map((lot) => {
    const limit = lot.available + units(saved, lot.id);
    return { ...lot, limit, remaining: Math.max(0, limit - units(current, lot.id)) };
  });
}

/** "Keto 400 · Diciembre 2", con el nombre adelante si lo cargaron con uno. */
export function stockLotLabel(lot: StockLot): string {
  return `${lot.notes ? `${lot.notes} · ` : ''}${lot.familyName.replace(/^men[uú]\s+/i, '')} ${lot.variantName} · ${lot.cycleAlias}`;
}

/** Los ítems del pedido que salen del stock. */
export function stockItemsPayload(
  picks: StockPicks,
  lots: readonly (StockLot & { offeringId: string })[],
): { offeringId: string; quantityUnits: number; stockLotId: string }[] {
  return lots.flatMap((lot) => {
    const quantity = picks.get(lot.id) ?? 0;
    return quantity > 0
      ? [{ offeringId: lot.offeringId, quantityUnits: quantity, stockLotId: lot.id }]
      : [];
  });
}
