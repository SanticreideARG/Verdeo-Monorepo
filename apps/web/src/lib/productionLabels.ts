/**
 * Etiquetas 2.0 (LABELS_2_PLAN.md): de los datos del período a las etiquetas de la tanda.
 *
 * Vive acá y no en la pantalla para poder probarlo: las claves tienen que ser estables (son las que
 * recuerdan qué se imprimió) y los grupos tienen que sumar exactamente lo pedido.
 */
import {
  cleanDishText,
  elaborationDay,
  familyShortName,
  sizeNumber,
  splitDishName,
  type LabelData,
  type ProductionLabel,
} from '@verdeo/labels';
import { bagCount, compareProducts, familyRank } from '@verdeo/orders';

/** Una etiqueta de cocina tal como la da el servidor: una por plato. */
export interface KitchenLabelRow {
  abbreviation: string;
  composable: boolean;
  customerName: string | null;
  dish: string;
  side: string | null;
  sizeName: string | null;
  /** Sólo en un Intuitivo: de quién es y de qué pedido (clave interna, no se muestra). */
  orderCustomer?: string | null;
  orderKey?: string | null;
}

/** Un grupo de la tanda: se tilda entero. */
export interface LabelGroup {
  /** Las verticales que se imprimen siempre (Keto 400 e Intuitivos); el resto, en "Mostrar más". */
  featured?: boolean;
  /** Para ordenar los menús en la jerarquía de productos (PRODUCT_ORDER.md). */
  product?: { composable: boolean; familyName: string; variantName: string };
  id: string;
  kind: 'menu' | 'plato';
  labels: ProductionLabel[];
  title: string;
}

/**
 * Las etiquetas de plato del período: las de las variedades, agrupadas por variedad (el pie); las de
 * un Intuitivo, un grupo por pedido con el nombre del cliente. Cada plato del Intuitivo lleva en el
 * pie el menú del que viene ("KETO", "REAL"), nunca "INTUITIVO".
 */
export function plateGroups(
  rows: readonly KitchenLabelRow[],
  productionDate: string,
): LabelGroup[] {
  const day = elaborationDay(productionDate);
  const groups = new Map<string, LabelGroup>();
  const seen = new Map<string, number>();
  for (const row of rows) {
    // El servidor separa por " / "; el menú también usa "|" entre el plato y su acompañamiento.
    const split = row.side
      ? { dish: cleanDishText(row.dish), side: cleanDishText(row.side) || null }
      : splitDishName(row.dish);
    const footer = `${row.abbreviation} ELAB # ${day}`;
    const ofOrder = row.composable && row.orderKey ? row.orderKey : null;
    // Por variedad y tamaño: sumados, el 250 y el 400 daban el doble de lo que se esperaba ver.
    const size = row.sizeName ? sizeNumber(row.sizeName) : '';
    const groupId = ofOrder
      ? `plato:pedido:${ofOrder}`
      : `plato:${row.abbreviation}${size ? `:${size}` : ''}`;
    const group = groups.get(groupId) ?? {
      id: groupId,
      kind: 'plato' as const,
      labels: [],
      title: ofOrder
        ? `Platos de ${row.orderCustomer ?? 'un Menú especial'}`
        : `Platos ${row.abbreviation}${size ? ` ${size}` : ''}`,
    };
    groups.set(groupId, group);
    // La clave: variedad, plato y número de repetición, que no cambia con la fecha de elaboración.
    const base = `plato:${ofOrder ? `${ofOrder}:` : ''}${row.abbreviation}:${row.sizeName ?? ''}:${split.dish}|${split.side ?? ''}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    group.labels.push({
      dish: split.dish,
      footer,
      key: `${base}:${String(n)}`,
      kind: 'plato',
      side: split.side,
    });
  }
  // Primero las variedades (en el orden en que llegan, que es la jerarquía); después los Intuitivos,
  // por cliente.
  const all = [...groups.values()];
  const ofOrders = all
    .filter((group) => group.id.startsWith('plato:pedido:'))
    .sort((left, right) => left.title.localeCompare(right.title, 'es-AR'));
  return [...all.filter((group) => !group.id.startsWith('plato:pedido:')), ...ofOrders];
}

/**
 * Las etiquetas de menú: una por bolsa. Las variedades fijas, una por vianda y agrupadas por
 * variedad y tamaño; los Intuitivos, un grupo por pedido (llevan el nombre) con una etiqueta cada
 * seis platos (`bagCount`). Cada Intuitivo va en sus bolsas: no se mezclan los de dos.
 */
export function menuGroups(rows: readonly LabelData[]): LabelGroup[] {
  const groups = new Map<string, LabelGroup>();
  const numbered = new Map<string, number>();
  for (const row of rows) {
    // Con "una etiqueta por plato" activado en la versión anterior, cada vianda llega repetida.
    if (row.dishIndex > 1) continue;
    /*
     * La clave numera las etiquetas del pedido, y no las unidades del renglón: con dos renglones
     * iguales (dos Intuitivos 400) las dos eran "la unidad 1" y la segunda se perdía (2026-12-16).
     * Con un solo renglón da lo mismo que antes, así lo ya impreso se sigue reconociendo.
     */
    const base = `menu:${row.orderPublicNumber}:${row.familyName}:${row.variantName}`;
    const first = numbered.get(base) ?? 0;
    const bags = row.composable ? bagCount(row.dishes.length) : 1;
    numbered.set(base, first + bags);
    const size = sizeNumber(row.variantName);
    /*
     * El Intuitivo lleva el nombre del cliente y el tamaño, nunca la palabra "Intuitivo" (2026-10-25).
     * Se imprimen siempre los Intuitivos y el Keto 400; el resto de las verticales, si se piden.
     */
    /*
     * Una vianda del stock de otro período lleva el nombre de quien la compra, como un Intuitivo
     * (2026-11-28): un grupo por pedido y variedad, siempre a la vista. Lleva el tamaño y el
     * nombre, sin la variedad, el período del lote ni fecha de elaboración (2026-12-04).
     */
    const named = Boolean(row.stockLabel);
    const groupId = row.composable
      ? `menu:intuitivo:${row.orderPublicNumber}`
      : named
        ? `menu:stock:${row.orderPublicNumber}:${row.familyName}:${row.variantName}`
        : `menu:${row.familyName}:${row.variantName}`;
    const featured =
      row.composable || named || (familyRank(row.familyName) === 0 && size === '400');
    const title = row.composable
      ? `${row.customerDisplayName} · Menú especial ${size}`
      : named
        ? `${row.customerDisplayName} · ${size} Kcal · stock`
        : `${familyShortName(row.familyName)} ${size}`;
    const group = groups.get(groupId) ?? {
      featured,
      id: groupId,
      kind: 'menu' as const,
      labels: [],
      product: {
        // Con los Intuitivos al final: también son de un cliente.
        composable: row.composable || named,
        familyName: row.familyName,
        variantName: row.variantName,
      },
      title,
    };
    groups.set(groupId, group);
    for (let bag = 1; bag <= bags; bag += 1) {
      group.labels.push({
        key: `${base}:${String(first + bag)}`,
        kind: 'menu',
        line: row.composable || named ? row.customerDisplayName : familyShortName(row.familyName),
        size,
      });
    }
  }
  // La jerarquía de productos: Keto 400, Keto 250, Antiage, Real, Vegetariano, Intuitivos (éstos,
  // entre sí, por cliente).
  return [...groups.values()].sort(
    (left, right) =>
      (left.product && right.product ? compareProducts(left.product, right.product) : 0) ||
      left.title.localeCompare(right.title, 'es-AR', { numeric: true }),
  );
}

/** Los tamaños de Keto con que se puede llenar la última hoja (Keto 250 desde 2026-11-25). */
export const FILLER_SIZES = ['400', '250'] as const;
export type FillerSize = (typeof FILLER_SIZES)[number];

/**
 * Etiquetas verticales Keto para llenar los lugares libres de la última hoja (2026-10-25): así
 * no se tira papel de etiquetas en blanco. Son sueltas: no se anotan como impresas.
 */
export function fillerLabels(
  count: number,
  size: FillerSize = '400',
  line = 'KETO',
): ProductionLabel[] {
  return Array.from({ length: Math.max(0, count) }, (_, index) => ({
    key: `suelta:relleno:keto-${size}:${String(index)}`,
    kind: 'menu' as const,
    line,
    size,
  }));
}

/** Una etiqueta suelta, para reponer: se repite `quantity` veces, con claves propias. */
export function looseLabels(
  template: ProductionLabel,
  quantity: number,
  already: readonly ProductionLabel[],
): ProductionLabel[] {
  const base = `suelta:${template.key.replace(/:\d+$/, '')}`;
  const used = already.filter((label) => label.key.startsWith(`${base}:`)).length;
  return Array.from({ length: quantity }, (_, index) => ({
    ...template,
    key: `${base}:${String(used + index)}`,
  }));
}

/**
 * Un grupo con etiquetas de más o de menos (el − / + de cada grupo). Las de menos se sacan del
 * final; las de más repiten las del grupo en orden y son sueltas: no se anotan como impresas.
 */
export function adjustGroup(group: LabelGroup, delta: number): ProductionLabel[] {
  if (delta <= 0) return group.labels.slice(0, Math.max(0, group.labels.length + delta));
  const extra = Array.from({ length: delta }, (_, index) => {
    const template = group.labels[index % group.labels.length];
    return template ? { ...template, key: `suelta:${group.id}:${String(index)}` } : null;
  }).filter((label): label is ProductionLabel => label !== null);
  return [...group.labels, ...extra];
}
