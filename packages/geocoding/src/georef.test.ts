import { describe, expect, it, vi } from 'vitest';

import {
  GeorefGeocodingProvider,
  GeorefPlaceFinder,
  LinkExpandingGeocodingProvider,
  LocationLinkGeocodingProvider,
  namedPlaces,
  parseCoordinatesFromLocationUrl,
  searchableAddress,
  type GeocodingCandidate,
  type GeocodingProvider,
} from './index.js';

const ORIGIN = { latitude: -34.6037, longitude: -58.3816 };

function entrada(extra: Record<string, unknown> = {}) {
  return {
    idempotencyKey: 'k-1',
    origin: ORIGIN,
    requestId: 'r-1',
    writtenAddress: 'Av. Rivadavia 1470, Zona General, Buenos Aires',
    ...extra,
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json' },
    status,
  });
}

function siguiente(candidates: GeocodingCandidate[] = []) {
  const geocode = vi.fn(() => Promise.resolve(candidates));
  return { geocode, provider: { geocode, key: 'openstreetmap' } as GeocodingProvider };
}

function georefFetch(direcciones: unknown[]) {
  return vi.fn((url: URL) =>
    Promise.resolve(
      url.pathname.endsWith('/ubicacion')
        ? json({ ubicacion: { departamento: { id: '02007' }, provincia: { id: '02' } } })
        : json({ cantidad: direcciones.length, direcciones }),
    ),
  );
}

describe('searchableAddress', () => {
  it('saca el piso o depto pegado al número', () => {
    expect(searchableAddress('Libertador 8520-17A, Núñez')).toEqual({
      places: ['Núñez'],
      street: 'Libertador 8520',
    });
    expect(searchableAddress('Mitre 400 piso 3 dto B').street).toBe('Mitre 400');
    expect(searchableAddress('Mitre 400 / 2').street).toBe('Mitre 400');
  });

  // Se buscaba entero y no aparecía nada.
  it('corta la calle en la altura: lo que sigue no lo entiende un buscador', () => {
    expect(
      searchableAddress('Silvio Ruggieri 299 Edif San Marcos 29 B dejar al guardia, Recoleta'),
    ).toEqual({ places: ['Recoleta'], street: 'Silvio Ruggieri 299' });
    expect(searchableAddress('25 de Mayo 300').street).toBe('25 de Mayo 300');
    expect(searchableAddress('Calle 7 n° 1234, La Plata').street).toBe('Calle 7 n° 1234');
    expect(searchableAddress('Gallo 606 torre 1 6to 4').street).toBe('Gallo 606');
  });

  it('descarta la zona de reparto, que no es un lugar', () => {
    expect(searchableAddress('Av. Rivadavia 1470, Zona General, Buenos Aires')).toEqual({
      places: ['Buenos Aires'],
      street: 'Av. Rivadavia 1470',
    });
  });
});

describe('enlaces de Maps', () => {
  it('prefiere el pin del lugar al centro de la vista', () => {
    expect(
      parseCoordinatesFromLocationUrl(
        'https://www.google.com/maps/place/X/@-34.50,-58.40,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d-34.5371!4d-58.4663',
      ),
    ).toEqual({ latitude: -34.5371, longitude: -58.4663 });
  });

  it('expande un enlace corto y conserva el original en el candidato', async () => {
    const fetchImpl = vi.fn(() =>
      Promise.resolve(
        new Response(null, {
          headers: {
            location:
              'https://www.google.com/maps/place/X/data=!4m2!3m1!1s0x0!8m2!3d-34.5371!4d-58.4663',
          },
          status: 302,
        }),
      ),
    );
    const provider = new LinkExpandingGeocodingProvider(
      new LocationLinkGeocodingProvider(),
      fetchImpl,
    );

    const [candidate] = await provider.geocode(
      entrada({ locationUrl: 'https://maps.app.goo.gl/abc123' }),
    );

    expect(candidate).toMatchObject({
      latitude: -34.5371,
      locationUrl: 'https://maps.app.goo.gl/abc123',
      longitude: -58.4663,
    });
  });

  it('no sale a enlaces que no son de Google', async () => {
    const fetchImpl = vi.fn();
    const provider = new LinkExpandingGeocodingProvider(
      new LocationLinkGeocodingProvider(),
      fetchImpl,
    );
    await provider.geocode(entrada({ locationUrl: 'https://ejemplo.com/a' }));
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('GeorefGeocodingProvider', () => {
  const rivadavia = {
    altura: { valor: 1470 },
    calle: { nombre: 'AV RIVADAVIA' },
    nomenclatura: 'AV RIVADAVIA 1470, Comuna 1, Ciudad Autónoma de Buenos Aires',
    provincia: { id: '02', nombre: 'Ciudad Autónoma de Buenos Aires' },
    ubicacion: { lat: -34.6088, lon: -58.3872 },
  };
  const comodoro = {
    altura: { valor: 1470 },
    calle: { nombre: 'AV COMOD MARTIN RIVADAVIA' },
    nomenclatura: 'AV COMOD MARTIN RIVADAVIA 1470, Comuna 13, Ciudad Autónoma de Buenos Aires',
    provincia: { id: '02', nombre: 'Ciudad Autónoma de Buenos Aires' },
    ubicacion: { lat: -34.5406, lon: -58.4622 },
  };

  it('busca sólo la calle y el número, en la provincia del origen', async () => {
    const fetchImpl = georefFetch([rivadavia]);
    const provider = new GeorefGeocodingProvider(
      siguiente().provider,
      fetchImpl as unknown as typeof fetch,
    );
    await provider.geocode(entrada());

    const busqueda = fetchImpl.mock.calls
      .map(([url]) => url)
      .find((url) => url.pathname.endsWith('/direcciones'));
    expect(busqueda?.searchParams.get('direccion')).toBe('Av. Rivadavia 1470');
    expect(busqueda?.searchParams.get('provincia')).toBe('02');
    // En la Ciudad, las comunas no acotan.
    expect(busqueda?.searchParams.get('departamento')).toBeNull();
  });

  it('entre dos calles con la misma altura, acepta la que se llama como se escribió', async () => {
    const provider = new GeorefGeocodingProvider(
      siguiente().provider,
      georefFetch([comodoro, rivadavia]) as unknown as typeof fetch,
    );
    const candidates = await provider.geocode(entrada());
    const best = [...candidates].sort((a, b) => b.confidence - a.confidence)[0];
    expect(best).toMatchObject({ confidence: 0.95, latitude: -34.6088 });
    expect(candidates.find((c) => c.latitude === -34.5406)?.confidence).toBeLessThan(0.9);
  });

  it('si Georef no la encuentra, sigue con el buscador siguiente', async () => {
    const next = siguiente();
    const provider = new GeorefGeocodingProvider(
      next.provider,
      georefFetch([]) as unknown as typeof fetch,
    );
    await provider.geocode(entrada());
    expect(next.geocode).toHaveBeenCalledTimes(1);
  });

  it('si Georef está caído, sigue con el buscador siguiente', async () => {
    const next = siguiente();
    const provider = new GeorefGeocodingProvider(
      next.provider,
      vi.fn(() => Promise.resolve(json({}, 503))),
    );
    await provider.geocode(entrada());
    expect(next.geocode).toHaveBeenCalledTimes(1);
  });

  it('descarta lo que queda lejos de la ciudad', async () => {
    const lejos = { ...rivadavia, ubicacion: { lat: -34.57, lon: -60.96 } };
    const next = siguiente();
    const provider = new GeorefGeocodingProvider(
      next.provider,
      georefFetch([lejos]) as unknown as typeof fetch,
    );
    expect(await provider.geocode(entrada())).toEqual([]);
    expect(next.geocode).toHaveBeenCalledTimes(1);
  });
});

describe('GeorefGeocodingProvider en una región', () => {
  it('busca en cada departamento y descarta lo que no cae cerca de una localidad', async () => {
    const neuquen = { latitude: -38.952, longitude: -68.059 };
    const regina = { latitude: -39.095, longitude: -67.082 };
    const direccion = (nomenclatura: string, lat: number, lon: number) => ({
      altura: { valor: 855 },
      calle: { nombre: 'TUCUMAN' },
      nomenclatura,
      ubicacion: { lat, lon },
    });
    const fetchImpl = vi.fn((url: URL) => {
      if (url.pathname.endsWith('/ubicacion')) {
        const enNeuquen = url.searchParams.get('lon')?.startsWith('-68');
        return Promise.resolve(
          new Response(
            JSON.stringify({
              ubicacion: {
                departamento: { id: enNeuquen ? '58035' : '62042' },
                provincia: { id: enNeuquen ? '58' : '62' },
              },
            }),
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            direcciones:
              url.searchParams.get('provincia') === '58'
                ? [direccion('TUCUMAN 855, Neuquén', -38.95, -68.06)]
                : [
                    direccion('TUCUMAN 855, Villa Regina', -39.1, -67.08),
                    direccion('TUCUMAN 855, Bariloche', -41.13, -71.3),
                  ],
          }),
        ),
      );
    });
    const next = { geocode: vi.fn(() => Promise.resolve([])), key: 'siguiente' };
    const provider = new GeorefGeocodingProvider(next, fetchImpl as unknown as typeof fetch);

    const found = await provider.geocode({
      area: { points: [neuquen, regina], radiusKm: 15 },
      idempotencyKey: 'k',
      origin: { latitude: -39.02, longitude: -67.57 },
      radiusKm: 60,
      requestId: 'r',
      writtenAddress: 'Tucumán 855',
    });

    expect(found.map((row) => row.formattedAddress).sort()).toEqual([
      'TUCUMAN 855, Neuquén',
      'TUCUMAN 855, Villa Regina',
    ]);
    // Con la misma calle en dos localidades no se puede estar seguro: elige una persona.
    expect(found.every((row) => row.confidence < 0.9)).toBe(true);
  });
});

describe('GeorefGeocodingProvider en el Alto Valle (2026-11-11)', () => {
  const neuquen = { latitude: -38.952, longitude: -68.059 };
  const plottier = { latitude: -38.946, longitude: -68.234 };
  const direccion = (localidad: string, lat: number, lon: number) => ({
    altura: { valor: 500 },
    calle: { nombre: 'GENERAL JOSE DE SAN MARTIN' },
    localidad_censal: { nombre: localidad },
    nomenclatura: `GENERAL JOSE DE SAN MARTIN 500, ${localidad}`,
    ubicacion: { lat, lon },
  });
  // Neuquén capital repite la misma dirección en varios tramos; Plottier viene detrás.
  const respuesta = [
    direccion('Neuquén', -38.95, -68.06),
    direccion('Neuquén', -38.9501, -68.0601),
    direccion('Neuquén', -38.9502, -68.0602),
    direccion('Plottier', -38.947, -68.233),
  ];
  const fetchImpl = () =>
    vi.fn((url: URL) =>
      Promise.resolve(
        url.pathname.endsWith('/ubicacion')
          ? json({ ubicacion: { departamento: { id: '58035' }, provincia: { id: '58' } } })
          : json({ direcciones: respuesta }),
      ),
    );
  const region = {
    area: { points: [neuquen, plottier], radiusKm: 15 },
    idempotencyKey: 'k',
    requestId: 'r',
    writtenAddress: 'San Martín 500',
  };

  it('pide más de diez por departamento y deja una sola por localidad', async () => {
    const llamar = fetchImpl();
    const provider = new GeorefGeocodingProvider(
      siguiente().provider,
      llamar as unknown as typeof fetch,
    );
    const found = await provider.geocode(region);
    const busqueda = llamar.mock.calls
      .map(([url]) => url)
      .find((url) => url.pathname.endsWith('/direcciones'));
    expect(busqueda?.searchParams.get('max')).toBe('100');
    expect(found.map((row) => row.city).sort()).toEqual(['Neuquén', 'Plottier']);
  });

  it('con la localidad del domicilio, sólo ofrece las de esa localidad', async () => {
    const next = siguiente();
    const provider = new GeorefGeocodingProvider(
      next.provider,
      fetchImpl() as unknown as typeof fetch,
    );
    const found = await provider.geocode({
      ...region,
      locality: { ...plottier, name: 'Plottier' },
    });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ city: 'Plottier', confidence: 0.95 });
    expect(next.geocode).not.toHaveBeenCalled();
  });

  it('si en esa localidad Georef no tiene la altura, sigue con el buscador siguiente', async () => {
    const next = siguiente();
    const llamar = vi.fn((url: URL) =>
      Promise.resolve(
        url.pathname.endsWith('/ubicacion')
          ? json({ ubicacion: { departamento: { id: '58035' }, provincia: { id: '58' } } })
          : json({ direcciones: respuesta.slice(0, 3) }),
      ),
    );
    const provider = new GeorefGeocodingProvider(next.provider, llamar as unknown as typeof fetch);
    expect(
      await provider.geocode({ ...region, locality: { ...plottier, name: 'Plottier' } }),
    ).toEqual([]);
    expect(next.geocode).toHaveBeenCalledTimes(1);
  });

  it('sin saber la localidad, suma los del buscador siguiente, sin darlos por seguros', async () => {
    const otro = {
      confidence: 0.95,
      formattedAddress: 'San Martín 500, Plottier',
      latitude: -38.948,
      longitude: -68.231,
      providerCandidateId: 'osm:1',
    };
    const next = siguiente([otro]);
    const llamar = vi.fn((url: URL) =>
      Promise.resolve(
        url.pathname.endsWith('/ubicacion')
          ? json({ ubicacion: { departamento: { id: '58035' }, provincia: { id: '58' } } })
          : json({ direcciones: respuesta.slice(0, 1) }),
      ),
    );
    const provider = new GeorefGeocodingProvider(next.provider, llamar as unknown as typeof fetch);
    const found = await provider.geocode(region);
    expect(found.map((row) => row.formattedAddress)).toContain('San Martín 500, Plottier');
    expect(found.find((row) => row.providerCandidateId === 'osm:1')?.confidence).toBe(0.75);
  });
});

describe('GeorefPlaceFinder', () => {
  const localidades = (rows: unknown[]) =>
    vi.fn(() => Promise.resolve(new Response(JSON.stringify({ localidades: rows }))));
  const fila = (nombre: string, provincia: string, lat: number, lon: number) => ({
    centroide: { lat, lon },
    nombre,
    provincia: { nombre: provincia },
  });

  it('saltea un nombre que existe en dos provincias', async () => {
    const fetchImpl = vi.fn((url: URL) =>
      localidades(
        url.searchParams.get('nombre') === 'General Roca'
          ? [
              fila('General Roca', 'Río Negro', -39, -67.5),
              fila('General Roca', 'Córdoba', -32, -61),
            ]
          : [fila('Cipolletti', 'Río Negro', -38.9, -68)],
      )(),
    );
    const finder = new GeorefPlaceFinder(fetchImpl as unknown as typeof fetch);

    expect(await finder.find(['General Roca', 'Cipolletti'])).toEqual({
      latitude: -38.9,
      longitude: -68,
    });
  });

  it('con la provincia escrita la pregunta acotada, y no toma nombres parecidos', async () => {
    const fetchImpl = localidades([fila('Colonia General Roca', 'Río Negro', -39, -67)]);
    const finder = new GeorefPlaceFinder(fetchImpl);

    expect(await finder.find(['General Roca, Río Negro, Argentina'])).toBeNull();
    const url = (fetchImpl.mock.calls[0] as unknown as [URL])[0];
    expect(url.searchParams.get('provincia')).toBe('Río Negro');
  });

  it('si Georef está caído no decide nada', async () => {
    const fetchImpl = vi.fn(() => Promise.reject(new Error('caído')));
    const finder = new GeorefPlaceFinder(fetchImpl);
    expect(await finder.find(['Cipolletti'])).toBeNull();
  });
});

// Mendoza (2026-11-30): el origen cae en Godoy Cruz y los domicilios de Luján salían ahí.
describe('GeorefGeocodingProvider en una ciudad con departamentos vecinos', () => {
  const MENDOZA = { latitude: -32.926, longitude: -68.845 };
  const fila = (departamento: string, lat: number) => ({
    altura: { valor: 500 },
    calle: { nombre: 'GRL J M BELGRANO' },
    departamento: { nombre: departamento },
    localidad_censal: { nombre: departamento },
    nomenclatura: `GRL J M BELGRANO 500, ${departamento}, Mendoza`,
    provincia: { id: '50', nombre: 'Mendoza' },
    ubicacion: { lat, lon: -68.86 },
  });
  const godoyCruz = fila('Godoy Cruz', -32.93);
  const lujan = fila('Luján de Cuyo', -33.035);

  function mendozaFetch(direcciones: unknown[]) {
    return vi.fn((url: URL) =>
      Promise.resolve(
        url.pathname.endsWith('/ubicacion')
          ? json({ ubicacion: { departamento: { id: '50021' }, provincia: { id: '50' } } })
          : url.pathname.endsWith('/departamentos')
            ? json({
                departamentos: [
                  'Capital',
                  'Godoy Cruz',
                  'Guaymallén',
                  'Las Heras',
                  'Luján de Cuyo',
                  'Maipú',
                ].map((nombre) => ({ nombre })),
              })
            : url.pathname.endsWith('/localidades')
              ? json({
                  localidades:
                    url.searchParams.get('nombre') === 'Chacras de Coria'
                      ? [{ departamento: { nombre: 'Luján de Cuyo' }, nombre: 'Chacras de Coria' }]
                      : [],
                })
              : json({ cantidad: direcciones.length, direcciones }),
      ),
    );
  }
  const mendoza = (extra: Record<string, unknown> = {}) =>
    entrada({ origin: MENDOZA, writtenAddress: 'Belgrano 500', ...extra });

  it('una localidad que no es departamento lleva al suyo: Chacras de Coria es Luján', async () => {
    const provider = new GeorefGeocodingProvider(
      siguiente().provider,
      mendozaFetch([godoyCruz, lujan]) as unknown as typeof fetch,
    );
    const candidates = await provider.geocode(
      mendoza({ writtenAddress: 'Belgrano 500, Chacras de Coria' }),
    );
    expect(candidates).toEqual([expect.objectContaining({ confidence: 0.95, latitude: -33.035 })]);
  });

  it('las abreviaturas de Georef no impiden la coincidencia exacta ("GRL VIAMONTE")', async () => {
    const viamonte = { ...lujan, calle: { nombre: 'GRL VIAMONTE' } };
    const diamante = { ...godoyCruz, calle: { nombre: 'RIO DIAMANTE' } };
    const provider = new GeorefGeocodingProvider(
      siguiente().provider,
      mendozaFetch([diamante, viamonte]) as unknown as typeof fetch,
    );
    const candidates = await provider.geocode(mendoza({ writtenAddress: 'Viamonte 500' }));
    expect(candidates.find((candidate) => candidate.confidence === 0.95)?.latitude).toBe(-33.035);
  });

  it('busca en toda la provincia, no sólo en el departamento del origen', async () => {
    const fetchImpl = mendozaFetch([godoyCruz]);
    const provider = new GeorefGeocodingProvider(
      siguiente().provider,
      fetchImpl as unknown as typeof fetch,
    );
    await provider.geocode(mendoza());
    const busqueda = fetchImpl.mock.calls
      .map(([url]) => url)
      .find((url) => url.pathname.endsWith('/direcciones'));
    expect(busqueda?.searchParams.get('provincia')).toBe('50');
    expect(busqueda?.searchParams.get('departamento')).toBeNull();
    expect(busqueda?.searchParams.get('max')).toBe('100');
  });

  it('con la ciudad del domicilio en Luján, sólo la de Luján, y segura', async () => {
    const provider = new GeorefGeocodingProvider(
      siguiente().provider,
      mendozaFetch([godoyCruz, lujan]) as unknown as typeof fetch,
    );
    const candidates = await provider.geocode(
      mendoza({ placeHints: [null, 'Luján de Cuyo', 'Zona General'] }),
    );
    expect(candidates).toEqual([expect.objectContaining({ confidence: 0.95, latitude: -33.035 })]);
  });

  it('"Luján" escrito en la dirección también cuenta', async () => {
    const provider = new GeorefGeocodingProvider(
      siguiente().provider,
      mendozaFetch([godoyCruz, lujan]) as unknown as typeof fetch,
    );
    const candidates = await provider.geocode(mendoza({ writtenAddress: 'Belgrano 500, Lujan' }));
    expect(candidates.map((candidate) => candidate.latitude)).toEqual([-33.035]);
  });

  it('si en Luján Georef no la tiene, no ofrece la de Godoy Cruz: sigue el buscador siguiente', async () => {
    const next = siguiente();
    const provider = new GeorefGeocodingProvider(
      next.provider,
      mendozaFetch([godoyCruz]) as unknown as typeof fetch,
    );
    expect(await provider.geocode(mendoza({ placeHints: ['Luján de Cuyo'] }))).toEqual([]);
    expect(next.geocode).toHaveBeenCalledTimes(1);
  });

  it('sin nada que diga el departamento, la misma calle en dos vecinos va a revisión', async () => {
    const provider = new GeorefGeocodingProvider(
      siguiente().provider,
      mendozaFetch([godoyCruz, lujan]) as unknown as typeof fetch,
    );
    const candidates = await provider.geocode(mendoza({ placeHints: ['Mendoza'] }));
    expect(candidates).toHaveLength(2);
    expect(candidates.every((candidate) => candidate.confidence < 0.9)).toBe(true);
  });
});

describe('namedPlaces', () => {
  it('reconoce el nombre entero o su palabra distintiva, no las de relleno', () => {
    const names = ['Luján de Cuyo', 'Godoy Cruz', 'Las Heras', 'San Martín'];
    expect(namedPlaces(['Lujan'], names)).toEqual(['lujan de cuyo']);
    expect(namedPlaces(['B° Bombal, Godoy Cruz'], names)).toEqual(['godoy cruz']);
    expect(namedPlaces(['Las Heras'], names)).toEqual(['las heras']);
    expect(namedPlaces(['San Rafael'], names)).toEqual([]);
  });
});
