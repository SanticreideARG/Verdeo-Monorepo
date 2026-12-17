/**
 * La norma de las bolsas (2026-12-16): en una entran hasta seis platos, y lo habitual son cinco.
 *
 * Vive en un solo lugar porque la usan tres cosas que tienen que coincidir: cuántas etiquetas
 * verticales lleva un Intuitivo, cuántos renglones ocupa en la hoja de reparto y cómo se separa uno
 * grande en varios.
 */
export const BAG_CAPACITY = 6;
export const BAG_USUAL = 5;

/** Cuántas bolsas lleva un menú con esa cantidad de platos: 6 → 1, 7 a 12 → 2, 13 a 18 → 3. */
export function bagCount(dishes: number): number {
  return Math.max(1, Math.ceil(dishes / BAG_CAPACITY));
}

/**
 * Los platos de un menú grande, repartidos por bolsa y en el mismo orden: de a cinco, con lo que
 * sobra en la última (13 → 5, 5 y 3). Si de a cinco no alcanzan las bolsas, las primeras llevan
 * seis (11 → 6 y 5).
 */
export function splitIntoBags<Dish>(dishes: readonly Dish[]): Dish[][] {
  const bags = bagCount(dishes.length);
  const withSix = Math.max(0, dishes.length - bags * BAG_USUAL);
  const result: Dish[][] = [];
  let start = 0;
  for (let bag = 0; bag < bags; bag += 1) {
    const size = bag < withSix ? BAG_CAPACITY : BAG_USUAL;
    result.push(dishes.slice(start, start + size));
    start += size;
  }
  return result;
}
