import { describe, expect, it } from 'vitest';

import {
  ConfigurableGeocodingProvider,
  GeocodingProviderError,
  GoogleMapsGeocodingProvider,
  LocationLinkGeocodingProvider,
  parseCoordinatesFromLocationUrl,
  parsePastedCoordinates,
  validateGeocodingCandidates,
} from './index.js';

describe('geocoding domain', () => {
  it('extracts coordinates from supported map URLs', () => {
    expect(parseCoordinatesFromLocationUrl('https://maps.google.com/?q=-34.6037,-58.3816')).toEqual(
      { latitude: -34.6037, longitude: -58.3816 },
    );
    expect(
      parseCoordinatesFromLocationUrl(
        'https://www.google.com/maps/place/test/@-31.4167,-64.1833,15z',
      ),
    ).toEqual({ latitude: -31.4167, longitude: -64.1833 });
  });

  it('does not invent coordinates for unresolved links', async () => {
    const provider = new LocationLinkGeocodingProvider();
    await expect(
      provider.geocode({
        idempotencyKey: 'test-1',
        locationUrl: 'https://maps.app.goo.gl/short-link',
        requestId: 'request-1',
        writtenAddress: 'Dirección escrita',
      }),
    ).resolves.toEqual([]);
  });

  it('rejects malformed provider candidates', () => {
    expect(() =>
      validateGeocodingCandidates([
        {
          confidence: 1.5,
          formattedAddress: 'Dirección',
          latitude: -34,
          longitude: -58,
          providerCandidateId: 'candidate-1',
        },
      ]),
    ).toThrow(/invalid candidate/);
  });
});

describe('GoogleMapsGeocodingProvider', () => {
  const googleResponse = {
    results: [
      {
        address_components: [
          { long_name: 'Neuquén', types: ['locality'] },
          { long_name: 'Centro', types: ['sublocality'] },
        ],
        formatted_address: 'Av. Argentina 100, Neuquén, Argentina',
        geometry: { location: { lat: -38.951, lng: -68.059 }, location_type: 'ROOFTOP' },
        place_id: 'place-1',
      },
    ],
    status: 'OK',
  };

  function stubFetch(body: unknown, ok = true): typeof fetch {
    return (() =>
      Promise.resolve({
        json: () => Promise.resolve(body),
        ok,
        status: ok ? 200 : 500,
      })) as unknown as typeof fetch;
  }

  it('maps a Google result onto a candidate, scoring ROOFTOP as full confidence', async () => {
    const provider = new GoogleMapsGeocodingProvider('key', stubFetch(googleResponse));

    const [candidate] = await provider.geocode({
      idempotencyKey: 'test-1',
      requestId: 'request-1',
      writtenAddress: 'Av. Argentina 100',
    });

    expect(candidate).toMatchObject({
      city: 'Neuquén',
      confidence: 1,
      latitude: -38.951,
      longitude: -68.059,
      providerCandidateId: 'place-1',
      sector: 'Centro',
    });
  });

  // A pasted Maps link is a coordinate the operator picked by hand; no text search improves on it,
  // so it short-circuits before the API is ever called.
  // Mendoza (2026-11-30): sin la ciudad del domicilio, el recuadro del origen la llevaba a Godoy Cruz.
  it('suma la ciudad del domicilio a la búsqueda si la dirección no la nombra', async () => {
    const urls: URL[] = [];
    const fetchImpl = ((url: URL) => {
      urls.push(url);
      return Promise.resolve({
        json: () => Promise.resolve(googleResponse),
        ok: true,
        status: 200,
      });
    }) as unknown as typeof fetch;
    const provider = new GoogleMapsGeocodingProvider('key', fetchImpl);
    const base = { idempotencyKey: 'k', requestId: 'r' };
    await provider.geocode({ ...base, cityHint: 'Luján de Cuyo', writtenAddress: 'Belgrano 500' });
    await provider.geocode({
      ...base,
      cityHint: 'Luján de Cuyo',
      writtenAddress: 'Belgrano 500, Lujan de Cuyo',
    });
    // Sin ciudad en el domicilio, la zona si es un lugar; "Zona Sur" no lo es.
    await provider.geocode({
      ...base,
      cityHint: 'Mendoza',
      placeHints: [null, 'Luján'],
      writtenAddress: 'Belgrano 500',
    });
    await provider.geocode({
      ...base,
      cityHint: 'Mendoza',
      placeHints: [null, 'Zona Sur'],
      writtenAddress: 'Belgrano 500',
    });
    expect(urls.map((url) => url.searchParams.get('address'))).toEqual([
      'Belgrano 500, Luján de Cuyo',
      'Belgrano 500, Lujan de Cuyo',
      'Belgrano 500, Luján',
      'Belgrano 500, Mendoza',
    ]);
  });

  it('prefers a pasted location link over calling the API', async () => {
    const failingFetch = (() => {
      throw new Error('should not be called');
    }) as unknown as typeof fetch;
    const provider = new GoogleMapsGeocodingProvider('key', failingFetch);

    const [candidate] = await provider.geocode({
      idempotencyKey: 'test-2',
      locationUrl: 'https://maps.google.com/?q=-38.95,-68.05',
      requestId: 'request-2',
      writtenAddress: 'Av. Argentina 100',
    });

    expect(candidate).toMatchObject({ confidence: 1, latitude: -38.95, longitude: -68.05 });
  });

  it('treats ZERO_RESULTS as an empty answer, not a failure', async () => {
    const provider = new GoogleMapsGeocodingProvider(
      'key',
      stubFetch({ results: [], status: 'ZERO_RESULTS' }),
    );

    await expect(
      provider.geocode({
        idempotencyKey: 'test-3',
        requestId: 'request-3',
        writtenAddress: 'Calle inexistente 9999',
      }),
    ).resolves.toEqual([]);
  });
});

describe('ConfigurableGeocodingProvider', () => {
  it('falls back to link parsing when no key is configured', async () => {
    const provider = new ConfigurableGeocodingProvider(() => Promise.resolve(null));

    const [candidate] = await provider.geocode({
      idempotencyKey: 'test-4',
      locationUrl: 'https://maps.google.com/?q=-34.6,-58.4',
      requestId: 'request-4',
      writtenAddress: 'Av. Rivadavia 100',
    });

    expect(candidate).toMatchObject({ latitude: -34.6, longitude: -58.4 });
  });

  // An outage must not block address validation: the operator can still confirm by hand.
  it('falls back when the configured provider is unavailable', async () => {
    const provider = new ConfigurableGeocodingProvider(
      () => Promise.resolve('key'),
      () => ({
        geocode: () =>
          Promise.reject(
            new GeocodingProviderError('PROVIDER_UNAVAILABLE', 'Google Geocoding is unreachable'),
          ),
        key: 'google-maps',
      }),
    );

    const [candidate] = await provider.geocode({
      idempotencyKey: 'test-5',
      locationUrl: 'https://maps.google.com/?q=-34.6,-58.4',
      requestId: 'request-5',
      writtenAddress: 'Av. Rivadavia 100',
    });

    expect(candidate).toMatchObject({ latitude: -34.6, longitude: -58.4 });
  });
});

describe('ubicaciones pegadas de Google Maps', () => {
  it('lee el punto de los enlaces /place/ y /search/', () => {
    expect(
      parseCoordinatesFromLocationUrl('https://www.google.com/maps/place/-34.6036,-58.3816'),
    ).toEqual({ latitude: -34.6036, longitude: -58.3816 });
    expect(
      parseCoordinatesFromLocationUrl(
        'https://www.google.com/maps/search/-34.6036,+-58.3816?entry=tts',
      ),
    ).toEqual({ latitude: -34.6036, longitude: -58.3816 });
  });

  it('lee coordenadas decimales y en grados, minutos y segundos', () => {
    expect(parsePastedCoordinates('-34.60361, -58.38158')).toEqual({
      latitude: -34.60361,
      longitude: -58.38158,
    });
    expect(parsePastedCoordinates('-34.60361 -58.38158')).toEqual({
      latitude: -34.60361,
      longitude: -58.38158,
    });
    expect(parsePastedCoordinates(`34°36'13.0"S 58°22'53.7"W`)).toEqual({
      latitude: -34.603611,
      longitude: -58.381583,
    });
    expect(parsePastedCoordinates('Av. Corrientes 1234')).toBeNull();
    expect(parsePastedCoordinates('https://maps.app.goo.gl/abc')).toBeNull();
  });
});
