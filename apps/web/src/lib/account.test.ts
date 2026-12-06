import { describe, expect, it } from 'vitest';

import { daysBetween, joinedLabel, signInOptions, timeSince } from './account.js';

describe('Mi perfil (2026-12-05)', () => {
  const now = new Date('2026-12-05T15:00:00-03:00');

  it('dice cuánto hace que está en Verdeo', () => {
    expect(timeSince('2026-12-05T09:00:00-03:00', now)).toBe('hoy');
    expect(timeSince('2026-12-04T09:00:00-03:00', now)).toBe('hace 1 día');
    expect(timeSince('2026-11-23T09:00:00-03:00', now)).toBe('hace 12 días');
    expect(timeSince('2026-03-01T09:00:00-03:00', now)).toBe('hace 9 meses');
    expect(timeSince('2025-12-01T09:00:00-03:00', now)).toBe('hace 1 año');
    expect(timeSince('2025-09-20T09:00:00-03:00', now)).toBe('hace 1 año y 2 meses');
  });

  it('cuenta los días y nombra el mes en que entró', () => {
    expect(daysBetween('2026-12-01T15:00:00-03:00', now)).toBe(4);
    expect(joinedLabel('2026-03-01T12:00:00Z')).toBe('marzo de 2026');
    // El 1 de marzo a las 01 UTC todavía es febrero en Argentina.
    expect(joinedLabel('2026-03-01T01:00:00Z')).toBe('febrero de 2026');
  });

  it('muestra las formas de entrar, vinculadas o no', () => {
    expect(signInOptions(['password'])).toEqual([
      { label: 'Email y contraseña', linked: true },
      { label: 'Cuenta de Google', linked: false },
    ]);
    expect(signInOptions(['supabase', 'otra'])).toEqual([
      { label: 'Email y contraseña', linked: false },
      { label: 'Cuenta de Google', linked: true },
      { label: 'otra', linked: true },
    ]);
  });
});
