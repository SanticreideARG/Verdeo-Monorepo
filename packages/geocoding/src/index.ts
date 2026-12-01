export interface GeocodingCandidate {
  city?: string | undefined;
  confidence: number;
  formattedAddress: string;
  latitude: number;
  locationUrl?: string | undefined;
  longitude: number;
  providerCandidateId: string;
  sector?: string | undefined;
}

export interface GeocodingInput {
  /** Ordenar el texto con IA antes de buscarlo. Por defecto sí; una ciudad puede apagarlo. */
  normalize?: boolean | undefined;
  /** La ciudad que ya se conoce del domicilio, para orientar al normalizador. */
  cityHint?: string | undefined;
  idempotencyKey: string;
  locationUrl?: string | undefined;
  /** El origen de la ciudad: le dice al buscador en qué provincia buscar y qué resultado queda cerca. */
  origin?: { latitude: number; longitude: number } | undefined;
  /** Hasta dónde llega la ciudad desde el origen: lo que cae más lejos no es de acá. */
  radiusKm?: number | undefined;
  /**
   * Una región de varias localidades (el Alto Valle, que cruza dos provincias): vale lo que cae
   * cerca de alguna de ellas. `origin` y `radiusKm` quedan como el recuadro que las contiene.
   */
  area?:
    { points: readonly { latitude: number; longitude: number }[]; radiusKm: number } | undefined;
  /**
   * La localidad del domicilio dentro de una región, cuando la dirección, la zona o la ciudad del
   * domicilio la nombran ("Plottier"). Se busca sólo ahí (2026-11-11): en el Alto Valle la misma calle
   * existe en cinco localidades y Neuquén capital tapaba a las demás.
   */
  locality?: { latitude: number; longitude: number; name: string } | undefined;
  /**
   * Lo que se sabe del lugar del domicilio fuera de la calle (2026-11-30): la ciudad cargada y
   * el nombre de la zona (nunca la segunda línea: piso y depto no viajan al mapa). Si nombran un departamento o una localidad ("Luján"), el
   * buscador se queda con lo de ahí: en Mendoza la misma calle existe en Godoy Cruz y en Luján.
   */
  placeHints?: readonly (string | null | undefined)[] | undefined;
  requestId: string;
  writtenAddress: string;
}

export interface GeocodingProvider {
  readonly key: string;
  geocode(input: GeocodingInput): Promise<readonly GeocodingCandidate[]>;
}

export class GeocodingProviderError extends Error {
  public constructor(
    public readonly code: 'INVALID_RESPONSE' | 'PROVIDER_UNAVAILABLE',
    message: string,
  ) {
    super(message);
    this.name = 'GeocodingProviderError';
  }
}

/** El radio de una ciudad cuando no se configuró otro (el mismo que usan las reglas). */
export const DEFAULT_CITY_RADIUS_KM = 60;

/** Hasta dónde llega cada localidad de una región: el pueblo y sus chacras, no el de al lado. */
export const LOCALITY_RADIUS_KM = 15;

/** El recuadro de `radiusKm` alrededor de un punto, para acotar la búsqueda a la ciudad. */
export function boundingBox(
  origin: { latitude: number; longitude: number },
  radiusKm: number,
): { east: number; north: number; south: number; west: number } {
  const latDelta = radiusKm / 111;
  const lonDelta = radiusKm / (111 * Math.max(0.2, Math.cos((origin.latitude * Math.PI) / 180)));
  const round = (value: number) => Number(value.toFixed(5));
  return {
    east: round(origin.longitude + lonDelta),
    north: round(origin.latitude + latDelta),
    south: round(origin.latitude - latDelta),
    west: round(origin.longitude - lonDelta),
  };
}

function validCoordinates(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function coordinatePair(value: string | null): { latitude: number; longitude: number } | null {
  if (!value) return null;
  const match = value.match(/(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (!match?.[1] || !match[2]) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  return validCoordinates(latitude, longitude) ? { latitude, longitude } : null;
}

export function parseCoordinatesFromLocationUrl(
  locationUrl: string,
): { latitude: number; longitude: number } | null {
  let url: URL;
  try {
    url = new URL(locationUrl);
  } catch {
    return null;
  }
  // El pin del lugar ("!3d<lat>!4d<lng>" en los enlaces largos de Maps) es más preciso que el
  // centro de la vista ("@lat,lng"), que puede estar corrido.
  const pin = url.href.match(/!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/);
  if (pin?.[1] && pin[2]) {
    const latitude = Number(pin[1]);
    const longitude = Number(pin[2]);
    if (validCoordinates(latitude, longitude)) return { latitude, longitude };
  }
  for (const key of ['q', 'query', 'll', 'center']) {
    const parsed = coordinatePair(url.searchParams.get(key));
    if (parsed) return parsed;
  }
  // "/maps/place/-34.6,-58.4" y "/maps/search/-34.6,+-58.4": el punto que se busca o se marca.
  let pathname = url.pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    // Un %-escape roto: se mira tal cual.
  }
  const placed = coordinatePair(
    pathname.match(/\/(?:place|search)\/([-+\d.,\s]+)(?:\/|$)/)?.[1]?.replace(/\+/g, '') ?? null,
  );
  if (placed) return placed;
  const pathMatch = pathname.match(/@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/);
  if (!pathMatch?.[1] || !pathMatch[2]) return null;
  const latitude = Number(pathMatch[1]);
  const longitude = Number(pathMatch[2]);
  return validCoordinates(latitude, longitude) ? { latitude, longitude } : null;
}

/**
 * Coordenadas pegadas como texto, en los formatos que da Google Maps:
 *
 * - decimales, como las copia Maps al tocar un punto: "-34.60361, -58.38158" (también sin coma);
 * - grados, minutos y segundos, como las muestra al lado del punto: 34°36'13.0"S 58°22'53.7"W.
 *
 * Devuelve null si no son coordenadas (un enlace, una dirección): de eso se encarga otro camino.
 */
export function parsePastedCoordinates(
  text: string,
): { latitude: number; longitude: number } | null {
  const value = text.trim();
  const decimal = value.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (decimal?.[1] && decimal[2]) {
    const latitude = Number(decimal[1]);
    const longitude = Number(decimal[2]);
    return validCoordinates(latitude, longitude) ? { latitude, longitude } : null;
  }
  const part = String.raw`(\d{1,3})\s*°\s*(\d{1,2})\s*['’′]\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:"|”|″|'')?\s*([NSEWO])`;
  const dms = value.match(new RegExp(`^${part}[\\s,]+${part}$`, 'i'));
  if (!dms) return null;
  const toDecimal = (degrees?: string, minutes?: string, seconds?: string, hemisphere?: string) => {
    const amount =
      Number(degrees) + Number(minutes) / 60 + Number((seconds ?? '0').replace(',', '.')) / 3600;
    return /[SWO]/i.test(hemisphere ?? '') ? -amount : amount;
  };
  const first = toDecimal(dms[1], dms[2], dms[3], dms[4]);
  const second = toDecimal(dms[5], dms[6], dms[7], dms[8]);
  // Latitud primero (N/S), como la da Maps; si vienen al revés, se acomodan.
  const latitudeFirst = /[NS]/i.test(dms[4] ?? '');
  const latitude = latitudeFirst ? first : second;
  const longitude = latitudeFirst ? second : first;
  return validCoordinates(latitude, longitude)
    ? { latitude: Number(latitude.toFixed(6)), longitude: Number(longitude.toFixed(6)) }
    : null;
}

export function validateGeocodingCandidates(
  candidates: readonly GeocodingCandidate[],
): GeocodingCandidate[] {
  if (candidates.length > 20) {
    throw new GeocodingProviderError(
      'INVALID_RESPONSE',
      'The provider returned too many candidates',
    );
  }
  const unique = new Map<string, GeocodingCandidate>();
  for (const candidate of candidates) {
    if (
      !validCoordinates(candidate.latitude, candidate.longitude) ||
      !Number.isFinite(candidate.confidence) ||
      candidate.confidence < 0 ||
      candidate.confidence > 1 ||
      !candidate.formattedAddress.trim() ||
      !candidate.providerCandidateId.trim()
    ) {
      throw new GeocodingProviderError(
        'INVALID_RESPONSE',
        'The provider returned an invalid candidate',
      );
    }
    unique.set(candidate.providerCandidateId, candidate);
  }
  return [...unique.values()];
}

interface GoogleAddressComponent {
  long_name?: unknown;
  types?: unknown;
}

interface GoogleGeocodingResponse {
  results?: {
    formatted_address?: unknown;
    geometry?: { location?: { lat?: unknown; lng?: unknown }; location_type?: unknown };
    place_id?: unknown;
    address_components?: GoogleAddressComponent[];
  }[];
  status?: unknown;
}

/** Google's `location_type` is a coarse quality signal, mapped onto our 0..1 confidence scale. */
const GOOGLE_CONFIDENCE_BY_LOCATION_TYPE: Record<string, number> = {
  APPROXIMATE: 0.4,
  GEOMETRIC_CENTER: 0.6,
  RANGE_INTERPOLATED: 0.8,
  ROOFTOP: 1,
};

function googleComponent(
  components: readonly GoogleAddressComponent[],
  type: string,
): string | undefined {
  for (const component of components) {
    const types = component.types;
    if (Array.isArray(types) && types.includes(type) && typeof component.long_name === 'string') {
      return component.long_name;
    }
  }
  return undefined;
}

/**
 * Real address lookup through Google's Geocoding API. Slots in behind the same `GeocodingProvider`
 * interface as `LocationLinkGeocodingProvider`, so enabling it is a wiring change in app.ts and
 * nothing else — callers never learn which provider answered.
 *
 * A pasted Maps link still wins when present: it is an exact coordinate the operator chose by hand,
 * which no text search can improve on.
 */
export class GoogleMapsGeocodingProvider implements GeocodingProvider {
  public readonly key = 'google-maps';

  public constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
    /** Biases results toward the country the operation actually delivers in. */
    private readonly regionCode = 'ar',
  ) {}

  public async geocode(input: GeocodingInput): Promise<readonly GeocodingCandidate[]> {
    const fromLink = input.locationUrl ? parseCoordinatesFromLocationUrl(input.locationUrl) : null;
    if (fromLink) {
      return [
        {
          confidence: 1,
          formattedAddress: input.writtenAddress,
          latitude: fromLink.latitude,
          locationUrl: input.locationUrl,
          longitude: fromLink.longitude,
          providerCandidateId: `${fromLink.latitude.toFixed(6)},${fromLink.longitude.toFixed(6)}`,
        },
      ];
    }

    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    const locality = input.locality;
    const namesLocality =
      locality &&
      input.writtenAddress
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .includes(
          locality.name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase(),
        );
    /*
     * Sin localidad de una región, la ciudad del domicilio (2026-11-30): con sólo "Belgrano 500" y
     * el recuadro de Mendoza, Google devolvía la de Godoy Cruz aunque el domicilio fuera de Luján.
     */
    const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    // La ciudad del domicilio o, si no hay, la zona cuando es un lugar ("Luján"; "Zona Sur" no).
    const placeHint = (input.placeHints ?? []).find(
      (text): text is string =>
        Boolean(text?.trim()) && !/\d/.test(text ?? '') && !/^\s*zona\b/i.test(text ?? ''),
    );
    const hint = (placeHint ?? input.cityHint)?.replace(/,?\s*argentina\s*$/i, '').trim();
    const namesHint = hint ? plain(input.writtenAddress).includes(plain(hint)) : true;
    url.searchParams.set(
      'address',
      locality && !namesLocality
        ? `${input.writtenAddress}, ${locality.name}`
        : !locality && hint && !namesHint
          ? `${input.writtenAddress}, ${hint}`
          : input.writtenAddress,
    );
    url.searchParams.set('key', this.apiKey);
    url.searchParams.set('region', this.regionCode);
    url.searchParams.set('components', 'country:AR');
    const center = locality ?? input.origin;
    if (center) {
      const box = boundingBox(
        center,
        locality ? LOCALITY_RADIUS_KM : (input.radiusKm ?? DEFAULT_CITY_RADIUS_KM),
      );
      url.searchParams.set(
        'bounds',
        `${String(box.south)},${String(box.west)}|${String(box.north)},${String(box.east)}`,
      );
    }

    let body: GoogleGeocodingResponse;
    try {
      const response = await this.fetchImpl(url, { headers: { accept: 'application/json' } });
      if (!response.ok) {
        throw new GeocodingProviderError(
          'PROVIDER_UNAVAILABLE',
          `Google Geocoding responded ${response.status}`,
        );
      }
      body = (await response.json()) as GoogleGeocodingResponse;
    } catch (error) {
      if (error instanceof GeocodingProviderError) throw error;
      throw new GeocodingProviderError('PROVIDER_UNAVAILABLE', 'Google Geocoding is unreachable');
    }

    // ZERO_RESULTS is a valid empty answer, not a failure: the operator then corrects by hand.
    if (body.status === 'ZERO_RESULTS') return [];
    if (body.status !== 'OK') {
      throw new GeocodingProviderError(
        'PROVIDER_UNAVAILABLE',
        `Google Geocoding returned status ${String(body.status)}`,
      );
    }

    const candidates: GeocodingCandidate[] = [];
    for (const result of (body.results ?? []).slice(0, 20)) {
      const latitude = result.geometry?.location?.lat;
      const longitude = result.geometry?.location?.lng;
      const placeId = result.place_id;
      if (
        typeof latitude !== 'number' ||
        typeof longitude !== 'number' ||
        typeof placeId !== 'string' ||
        typeof result.formatted_address !== 'string'
      ) {
        continue;
      }
      const components = result.address_components ?? [];
      const locationType = result.geometry?.location_type;
      candidates.push({
        city:
          googleComponent(components, 'locality') ??
          googleComponent(components, 'administrative_area_level_2'),
        confidence:
          (typeof locationType === 'string'
            ? GOOGLE_CONFIDENCE_BY_LOCATION_TYPE[locationType]
            : undefined) ?? 0.5,
        formattedAddress: result.formatted_address,
        latitude,
        locationUrl: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
        longitude,
        providerCandidateId: placeId,
        sector: googleComponent(components, 'sublocality'),
      });
    }

    // Reuse the shared validator so a malformed Google payload fails the same way any other
    // provider's would, rather than reaching the database as a bad coordinate.
    return validateGeocodingCandidates(candidates);
  }
}

/**
 * Picks the real provider per call instead of at construction time, because the Google key lives in
 * the database (Ajustes) rather than in an environment variable — it can be added, changed, or
 * disabled while the server is running, and a provider chosen at boot would never see that.
 *
 * Falls back to `LocationLinkGeocodingProvider` whenever no key is configured, so validating an
 * address by pasting a Maps link keeps working exactly as before with nothing set up.
 */
export class ConfigurableGeocodingProvider implements GeocodingProvider {
  public readonly key = 'configurable';

  public constructor(
    private readonly resolveApiKey: () => Promise<string | null>,
    private readonly buildGoogleProvider: (apiKey: string) => GeocodingProvider = (apiKey) =>
      new GoogleMapsGeocodingProvider(apiKey),
    /**
     * Sin clave de Google, o con Google caído. Por defecto sólo lee enlaces de ubicación; el
     * servidor pasa OpenStreetMap, que además busca la dirección escrita.
     */
    private readonly fallback: GeocodingProvider = new LocationLinkGeocodingProvider(),
  ) {}

  public async geocode(input: GeocodingInput): Promise<readonly GeocodingCandidate[]> {
    const apiKey = await this.resolveApiKey().catch(() => null);
    if (!apiKey) return this.fallback.geocode(input);
    try {
      return await this.buildGoogleProvider(apiKey).geocode(input);
    } catch (error) {
      // A provider outage must not block address validation: the operator can still confirm the
      // location by hand, which is exactly what the fallback supports.
      if (error instanceof GeocodingProviderError && error.code === 'PROVIDER_UNAVAILABLE') {
        return this.fallback.geocode(input);
      }
      throw error;
    }
  }
}

export class LocationLinkGeocodingProvider implements GeocodingProvider {
  public readonly key = 'location-link';

  public geocode(input: GeocodingInput): Promise<readonly GeocodingCandidate[]> {
    const coordinates = input.locationUrl
      ? parseCoordinatesFromLocationUrl(input.locationUrl)
      : null;
    if (!coordinates) return Promise.resolve([]);
    return Promise.resolve([
      {
        confidence: 1,
        formattedAddress: input.writtenAddress,
        latitude: coordinates.latitude,
        locationUrl: input.locationUrl,
        longitude: coordinates.longitude,
        providerCandidateId: `${coordinates.latitude.toFixed(6)},${coordinates.longitude.toFixed(6)}`,
      },
    ]);
  }
}

export * from './sanitizer.js';
export * from './zone-in-address.js';
export * from './nominatim.js';
export * from './address-query.js';
export * from './georef.js';
export * from './link-expansion.js';
