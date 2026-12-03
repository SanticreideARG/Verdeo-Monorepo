import { describe, expect, it } from 'vitest';

import { duplicateGroupKey } from './duplicateDismissals.js';

describe('duplicateGroupKey', () => {
  const a = '0b0c3f9e-1111-4a5b-9c1d-000000000001';
  const b = '0b0c3f9e-1111-4a5b-9c1d-000000000002';
  const c = '0b0c3f9e-1111-4a5b-9c1d-000000000003';

  it('es la misma para los mismos pedidos, en cualquier orden', () => {
    expect(duplicateGroupKey([a, b])).toBe(duplicateGroupKey([b, a]));
    expect(duplicateGroupKey([a, b])).toMatch(/^repetido:[0-9a-z]+$/);
  });

  // "No volver a mostrar" es sólo para ese grupo: otro pedido igual vuelve a avisar.
  it('cambia si al grupo se le suma otro pedido, o si es otro grupo', () => {
    expect(duplicateGroupKey([a, b, c])).not.toBe(duplicateGroupKey([a, b]));
    expect(duplicateGroupKey([a, c])).not.toBe(duplicateGroupKey([a, b]));
  });

  it('cabe en la clave de las tarjetas escondidas aun con muchos pedidos', () => {
    const many = Array.from({ length: 50 }, (_, index) => `${a}-${String(index)}`);
    expect(duplicateGroupKey(many).length).toBeLessThanOrEqual(200);
  });
});
