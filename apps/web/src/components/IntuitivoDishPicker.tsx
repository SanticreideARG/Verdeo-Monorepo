import type { MenuOffering, PickedDish } from '../lib/operations.js';

// Every fixed offering already carries its own five dishes (loaded with the menu, no extra
// endpoint needed) — dishes don't vary by size, only by variety, so a variety appearing once per
// size (e.g. "Keto 250" and "Keto 400") would otherwise list the same five dishes twice.
// Deduplicated by familyName, keeping the first size's dish list as the representative one.
function dishGroups(
  offerings: readonly MenuOffering[],
): { dishes: string[]; familyName: string }[] {
  const byFamily = new Map<string, string[]>();
  for (const offering of offerings) {
    if (offering.composable || byFamily.has(offering.familyName)) continue;
    byFamily.set(offering.familyName, offering.dishes);
  }
  return [...byFamily.entries()].map(([familyName, dishes]) => ({ dishes, familyName }));
}

/**
 * El motor del Intuitivo: todos los platos publicados esta semana, agrupados por variedad.
 *
 * Es el mismo componente en el formulario público y en "Tomar y confirmar pedidos", porque los dos
 * tienen que ofrecer exactamente lo que hay en el menú de la semana — antes se escribían los cinco
 * nombres a mano, sin ninguna relación con lo que de verdad se cocinaba.
 *
 * Cada plato lleva una cuenta y no un tilde. Un tilde sólo puede decir "sí o no", y la operación
 * pide que alguien se lleve dos porciones del mismo guiso: con un interruptor eso es imposible de
 * expresar, y con una cuenta es apretar "+" dos veces.
 *
 * La cantidad va de `minDishes` (lo que trae el tamaño) para arriba, sin techo (2026-11-17); un
 * `maxDishes` lo limita si se pasa.
 * Pasarse del estándar es un pedido válido y su precio lo propone el servidor. Quedarse corto, sólo
 * para el equipo (`allowFewer`, 2026-12-16), y también se cobra lo que lleva.
 */
export function IntuitivoDishPicker({
  allowFewer = false,
  maxDishes,
  minDishes,
  offerings,
  onChange,
  priceLabel,
  selected,
}: {
  /** Lo carga el equipo: `minDishes` es la referencia del tamaño y no un mínimo. */
  allowFewer?: boolean;
  maxDishes?: number | null | undefined;
  minDishes: number;
  offerings: readonly MenuOffering[];
  onChange: (next: PickedDish[]) => void;
  /**
   * El precio de la unidad con los platos elegidos, ya escrito ("$ 98.000,00"). Con platos de más
   * se muestra en el contador: "el precio se recalcula" no decía cuánto, y alguien podía creer que
   * catorce platos salían al precio de cinco.
   */
  priceLabel?: string | undefined;
  selected: readonly PickedDish[];
}) {
  const groups = dishGroups(offerings);
  const total = selected.length;
  const atLimit = maxDishes != null && total >= maxDishes;

  /*
   * Cada plato es "este plato de este menú": el mismo nombre en dos menús son dos platos, y la
   * cuenta de uno no toca la del otro.
   */
  const same = (left: PickedDish, right: PickedDish) =>
    left.dishName === right.dishName && left.familyName === right.familyName;

  function add(dish: PickedDish) {
    if (atLimit) return;
    onChange([...selected, dish]);
  }

  /*
   * Se quita la última aparición, no la primera.
   *
   * El orden de la lista es el orden de los slots, que es el que sale impreso en la etiqueta y el
   * que se lee contra la caja. Sacar del medio correría todo lo que viene después, y el plato que
   * alguien acaba de agregar no es el que tenía en la cabeza al apretar "−".
   */
  function remove(dish: PickedDish) {
    const last = selected.findLastIndex((current) => same(current, dish));
    if (last < 0) return;
    onChange(selected.filter((_, index) => index !== last));
  }

  const unresolved = [
    ...selected
      .filter((dish) => !dish.familyName)
      .reduce(
        (counts, dish) => counts.set(dish.dishName, (counts.get(dish.dishName) ?? 0) + 1),
        new Map<string, number>(),
      )
      .entries(),
  ];

  const faltan = minDishes - total;
  /*
   * Al llegar al mínimo se dice que se puede seguir.
   *
   * Decía "listo" y nada más, y "listo" suena a "no se puede agregar nada": quien quería llevar
   * más platos no sabía que el selector se lo permitía.
   */
  const margen = maxDishes == null ? null : maxDishes - total;
  const recalculo = priceLabel ? `cada unidad pasa a ${priceLabel}` : 'el precio se recalcula';
  const completo = faltan <= 0 || (allowFewer && total > 0);
  const estado =
    faltan > 0
      ? allowFewer && total > 0
        ? `${String(faltan)} menos que el tamaño · ${recalculo}`
        : `elegí ${String(faltan)} más`
      : total === minDishes
        ? margen === null
          ? 'listo · podés sumar más'
          : margen > 0
            ? `listo · podés sumar hasta ${String(margen)} más`
            : 'listo'
        : margen !== null && margen > 0
          ? `${String(total - minDishes)} de más · podés sumar ${String(margen)} más · ${recalculo}`
          : `${String(total - minDishes)} de más · ${recalculo}`;

  return (
    <div className="intuitivo-picker">
      <p className={`intuitivo-picker-count ${completo ? 'is-complete' : ''}`} role="status">
        <b>
          {total} de {minDishes}
        </b>
        {` · ${estado}`}
      </p>
      {/*
       * Los platos que no saben de qué menú vienen (pedidos de antes del cambio, con un nombre que
       * estaba en dos menús). Se sacan con "−" y se vuelven a elegir desde su menú, abajo.
       */}
      {unresolved.length > 0 ? (
        <div className="intuitivo-picker-group is-unresolved">
          <p className="intuitivo-picker-group-label">Sin menú de origen</p>
          <p className="intuitivo-picker-hint">
            No se sabe de qué menú son. Quitalos y elegilos de nuevo desde el menú que corresponde.
          </p>
          <div className="intuitivo-picker-dishes">
            {unresolved.map(([dishName, count]) => (
              <div className="intuitivo-picker-dish is-selected" key={dishName}>
                <span>{dishName}</span>
                <button
                  aria-label={`Quitar ${dishName} (sin menú)`}
                  onClick={() => remove({ dishName, familyName: '' })}
                  type="button"
                >
                  −
                </button>
                <b>{count}</b>
                <span aria-hidden="true" />
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {groups.map((group) => (
        <div className="intuitivo-picker-group" key={group.familyName}>
          <p className="intuitivo-picker-group-label">{group.familyName}</p>
          <div className="intuitivo-picker-dishes">
            {group.dishes.map((dishName) => {
              const dish = { dishName, familyName: group.familyName };
              const count = selected.filter((current) => same(current, dish)).length;
              return (
                <div
                  className={`intuitivo-picker-dish ${count > 0 ? 'is-selected' : ''}`}
                  key={dishName}
                >
                  <span>{dishName}</span>
                  <button
                    aria-label={`Quitar ${dishName} (${group.familyName})`}
                    disabled={count === 0}
                    onClick={() => remove(dish)}
                    type="button"
                  >
                    −
                  </button>
                  {/* La cuenta sólo cuando hay: un "0" en cada plato es ruido en una lista de veinte. */}
                  <b aria-hidden={count === 0}>{count > 0 ? count : ''}</b>
                  <button
                    aria-label={`Agregar ${dishName} (${group.familyName})`}
                    disabled={atLimit}
                    onClick={() => add(dish)}
                    type="button"
                  >
                    +
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {atLimit ? (
        <p className="intuitivo-picker-limit">Llegaste al máximo de {maxDishes} platos por menú.</p>
      ) : null}
      {groups.length === 0 ? (
        <p className="text-sm text-ink-muted">
          No hay platos publicados esta semana para elegir todavía.
        </p>
      ) : null}
    </div>
  );
}
