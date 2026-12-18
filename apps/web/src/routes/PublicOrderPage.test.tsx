import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../lib/api.js';
import { PublicOrderPage } from './PublicOrderPage.js';

vi.mock('../lib/api.js', () => ({ apiRequest: vi.fn() }));
vi.mock('../components/LandingAssistant.js', () => ({ LandingAssistant: () => null }));

const menu = {
  cycle: { alias: 'DIC 3', closeAt: '2026-12-21T12:00:00.000Z', id: 'c1' },
  id: 'm1',
  intuitivoMaxDishes: 15,
  intuitivoPricing: {},
  offerings: [
    {
      composable: false,
      currency: 'ARS',
      description: null,
      dishes: ['Plato A'],
      familyName: 'Menú Keto',
      id: 'o1',
      mealsPerUnit: 5,
      unitPriceMinor: 7_000_000,
      variantName: '250',
    },
  ],
};

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <PublicOrderPage />
    </MemoryRouter>,
  );
}
const menuCalls = () =>
  vi
    .mocked(apiRequest)
    .mock.calls.map(([path]) => path)
    .filter((path) => path.includes('/menu/current'));

describe('PublicOrderPage: la ciudad', () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockReset();
    vi.mocked(apiRequest).mockImplementation((path: string) => {
      const body = path.includes('operating-sites')
        ? {
            items: [
              { displayName: 'Buenos Aires', slug: 'baires' },
              { displayName: 'Mendoza', slug: 'mendoza' },
            ],
          }
        : path.includes('/menu/current')
          ? menu
          : { items: [] };
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    });
  });

  it('sin ciudad en el enlace no elige ninguna ni muestra precios; al elegirla, pide su menú', async () => {
    open('/pedido');
    await screen.findByRole('option', { name: 'Mendoza' });
    const select = screen.getByLabelText<HTMLSelectElement>('Ciudad');
    expect(select.value).toBe('');
    expect(menuCalls()).toEqual([]);
    expect(screen.queryByText('Tu selección')).toBeNull();

    fireEvent.change(select, { target: { value: 'mendoza' } });
    expect(await screen.findByText('Tu selección')).toBeTruthy();
    expect(menuCalls()).toEqual(['/api/v1/public/menu/current?site=mendoza']);
  });

  it('con la ciudad del enlace entra directo', async () => {
    open('/pedido?ciudad=mendoza');
    expect(await screen.findByText('Tu selección')).toBeTruthy();
    expect(screen.getByLabelText<HTMLSelectElement>('Ciudad').value).toBe('mendoza');
  });

  it('con una ciudad que ya no existe, vuelve a preguntar', async () => {
    open('/pedido?ciudad=otra');
    expect(await screen.findByText(/Con tu ciudad te mostramos/)).toBeTruthy();
    expect(screen.queryByText('Tu selección')).toBeNull();
  });
});
