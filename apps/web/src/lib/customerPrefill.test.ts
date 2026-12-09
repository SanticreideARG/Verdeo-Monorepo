import { describe, expect, it } from 'vitest';

import { customerFromInquiry, inquiryAddress } from './customerPrefill.js';

describe('Dar de alta al cliente de un correo sin pedido (2026-12-08)', () => {
  const consulta = {
    customerName: ' Lucía ',
    deliveryAddress: 'Lainez 549',
    email: 'lucia@example.com',
    locality: 'Neuquén',
    message: '',
    phone: '+5492995550101',
  };

  it('arma la ficha con lo que trajo el formulario', () => {
    expect(customerFromInquiry(consulta, '07/12/2026')).toEqual({
      displayName: 'Lucía',
      email: 'lucia@example.com',
      internalNotes: 'Llegó por correo el 07/12/2026, sin pedido.\nCiudad que escribió: Neuquén.',
      phone: '+5492995550101',
      writtenAddress: 'Lainez 549, Neuquén',
    });
  });

  it('no repite la ciudad si la dirección ya la dice, y sin dirección no inventa una', () => {
    expect(inquiryAddress({ ...consulta, deliveryAddress: 'Lainez 549, Neuquen' })).toBe(
      'Lainez 549, Neuquen',
    );
    expect(inquiryAddress({ ...consulta, deliveryAddress: null })).toBeNull();
  });

  it('el mensaje del cliente queda en las notas', () => {
    expect(
      customerFromInquiry({ ...consulta, message: '¿Llegan a Plottier?' }).internalNotes,
    ).toContain('Mensaje: «¿Llegan a Plottier?»');
  });
});
