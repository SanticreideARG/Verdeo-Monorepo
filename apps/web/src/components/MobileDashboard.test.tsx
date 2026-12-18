import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../lib/api.js';
import { MobileDashboard } from './MobileDashboard.js';

vi.mock('../lib/api.js', () => ({ apiRequest: vi.fn() }));

const summary = {
  date: '2026-12-18',
  drafts: 0,
  next: null,
  total: 10,
  unlocated: 0,
  unrouted: 0,
};

function show(response: () => Promise<Response>) {
  vi.mocked(apiRequest).mockImplementation(response);
  render(
    <MemoryRouter>
      <MobileDashboard
        data={{
          loaded: true,
          pendingOrders: 0,
          permissions: ['orders.read', 'orders.confirm'],
          reminders: [],
          unreadChat: 0,
        }}
      />
    </MemoryRouter>,
  );
}
const answer = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('MobileDashboard: el reparto de hoy', () => {
  beforeEach(() => vi.mocked(apiRequest).mockReset());

  it('con pedidos sin hoja de ruta los muestra y no dice "Todo al día"', async () => {
    show(() => answer({ ...summary, unrouted: 10 }));
    expect(await screen.findByText('10 sin hoja de ruta')).toBeTruthy();
    expect(screen.queryByText(/Todo al día/)).toBeNull();
  });

  it('con todo en su hoja de ruta, sí', async () => {
    show(() => answer(summary));
    expect(await screen.findByText(/Todo al día/)).toBeTruthy();
  });

  it('si no se pudo consultar, no lo afirma', async () => {
    show(() => answer({}, 500));
    expect(await screen.findByText(/No pudimos revisar los repartos/)).toBeTruthy();
    expect(screen.queryByText(/Todo al día/)).toBeNull();
  });
});
