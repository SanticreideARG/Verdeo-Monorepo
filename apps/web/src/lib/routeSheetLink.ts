/**
 * El enlace a la hoja de ruta en la cabecera de cada día de Pedidos (2026-11-28,
 * HOJA_DE_RUTA_COCINA_LOGIN_PLAN.md §1).
 *
 * - Hoy: "Gestionar hoja de ruta". Con hoja, la abre; sin hoja, lleva a Repartos para armarla.
 * - Un día pasado: "Ver hoja de ruta", directo a esa hoja. Si fueron varias (por zona o por
 *   ciudad), a la lista de ese día. Sin hoja, nada.
 * - Un día futuro: nada, por ahora.
 */

export interface DayRoute {
  deliveryDate: string;
  id: string;
  label: string | null;
}

export interface RouteSheetLink {
  text: string;
  to: string;
}

const ROUTES_PATH = '/app/reparto/rutas';

export function routeSheetLink(
  day: string,
  today: string,
  routes: readonly DayRoute[],
  permissions: { canManage: boolean; canRead: boolean },
): RouteSheetLink | null {
  if (!day || !permissions.canRead || day > today) return null;
  const ofDay = routes
    .filter((route) => route.deliveryDate === day)
    .sort((left, right) => (left.label ?? '').localeCompare(right.label ?? '', 'es-AR'));
  const verb = day === today && permissions.canManage ? 'Gestionar' : 'Ver';

  if (ofDay.length === 0) {
    // El de hoy sin hoja: en Repartos se arma. Uno pasado sin hoja no tiene a dónde ir.
    return day === today && permissions.canManage
      ? { text: 'Gestionar hoja de ruta', to: ROUTES_PATH }
      : null;
  }
  if (ofDay.length === 1 || day === today) {
    // Hoy con varias: se abre la primera y las otras quedan a un toque en la lista del día.
    const params = new URLSearchParams({ ruta: ofDay[0]!.id, vista: 'hojas' });
    if (ofDay.length > 1) params.set('fecha', day);
    return { text: `${verb} hoja de ruta`, to: `${ROUTES_PATH}?${params.toString()}` };
  }
  return {
    text: `${verb} hojas de ruta (${String(ofDay.length)})`,
    to: `${ROUTES_PATH}?${new URLSearchParams({ fecha: day, vista: 'hojas' }).toString()}`,
  };
}
