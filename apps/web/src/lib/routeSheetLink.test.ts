import { describe, expect, it } from 'vitest';

import { routeSheetLink, type DayRoute } from './routeSheetLink.js';

const TODAY = '2026-11-28';
const ALL = { canManage: true, canRead: true };
const route = (id: string, deliveryDate: string, label: string | null = null): DayRoute => ({
  deliveryDate,
  id,
  label,
});

describe('routeSheetLink (2026-11-28)', () => {
  it('hoy con una hoja: "Gestionar", con la hoja abierta', () => {
    expect(routeSheetLink(TODAY, TODAY, [route('r1', TODAY)], ALL)).toEqual({
      text: 'Gestionar hoja de ruta',
      to: '/app/reparto/rutas?ruta=r1&vista=hojas',
    });
  });

  it('hoy sin hoja: a Repartos para armarla; sin permiso de gestionar, nada', () => {
    expect(routeSheetLink(TODAY, TODAY, [], ALL)).toEqual({
      text: 'Gestionar hoja de ruta',
      to: '/app/reparto/rutas',
    });
    expect(routeSheetLink(TODAY, TODAY, [], { canManage: false, canRead: true })).toBeNull();
  });

  it('hoy con varias: abre la primera por etiqueta, con la lista del día', () => {
    const link = routeSheetLink(
      TODAY,
      TODAY,
      [route('r2', TODAY, 'Norte'), route('r1', TODAY, 'Centro')],
      ALL,
    );
    expect(link?.to).toBe('/app/reparto/rutas?ruta=r1&vista=hojas&fecha=2026-11-28');
  });

  it('un día pasado con una hoja: "Ver hoja de ruta", directo a esa hoja', () => {
    expect(routeSheetLink('2026-10-26', TODAY, [route('r9', '2026-10-26')], ALL)).toEqual({
      text: 'Ver hoja de ruta',
      to: '/app/reparto/rutas?ruta=r9&vista=hojas',
    });
  });

  it('un día pasado con varias: a la lista de ese día', () => {
    expect(
      routeSheetLink(
        '2026-10-26',
        TODAY,
        [route('a', '2026-10-26'), route('b', '2026-10-26'), route('c', '2026-10-27')],
        ALL,
      ),
    ).toEqual({
      text: 'Ver hojas de ruta (2)',
      to: '/app/reparto/rutas?fecha=2026-10-26&vista=hojas',
    });
  });

  it('sin hoja en un día pasado, un día futuro o sin permiso de ver: nada', () => {
    expect(routeSheetLink('2026-10-26', TODAY, [], ALL)).toBeNull();
    expect(routeSheetLink('2026-12-03', TODAY, [route('r', '2026-12-03')], ALL)).toBeNull();
    expect(
      routeSheetLink(TODAY, TODAY, [route('r', TODAY)], { canManage: false, canRead: false }),
    ).toBeNull();
    expect(routeSheetLink('', TODAY, [], ALL)).toBeNull();
  });

  it('hoy sin permiso de gestionar: "Ver hoja de ruta"', () => {
    expect(
      routeSheetLink(TODAY, TODAY, [route('r1', TODAY)], { canManage: false, canRead: true })?.text,
    ).toBe('Ver hoja de ruta');
  });
});
