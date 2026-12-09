/**
 * Los períodos del desplegable de Nuevo pedido (2026-12-08): del más reciente al más viejo, los
 * primeros `limit`. El elegido se agrega al final si quedó afuera, para que el desplegable no
 * muestre otro distinto al que está elegido.
 */
export function recentPeriods<T extends { cycle: { openAt: string }; id: string }>(
  menus: readonly T[],
  selectedId: string,
  limit: number,
): T[] {
  const sorted = [...menus].sort((a, b) => b.cycle.openAt.localeCompare(a.cycle.openAt));
  const recent = sorted.slice(0, limit);
  const selected = sorted.find((menu) => menu.id === selectedId);
  return selected && !recent.includes(selected) ? [...recent, selected] : recent;
}
