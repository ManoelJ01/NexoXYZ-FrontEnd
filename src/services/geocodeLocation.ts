export interface Coordinates {
  lat: number;
  lng: number;
}

export interface GeocodingProvider {
  readonly cacheId: string;
  geocode(normalizedLocation: string): Promise<Coordinates | null>;
}

type Cache = Record<string, Coordinates | null>;
type NominatimResult = { lat: string; lon: string };

const STORAGE_KEY = 'nexo-geocode-cache-v1';
const memoryCache = new Map<string, Coordinates | null>();
const pending = new Map<string, Promise<Coordinates | null>>();
let requestQueue: Promise<void> = Promise.resolve();
let lastRequestAt = 0;

function normalizeDisplayName(value: string): string {
  return value.trim().normalize('NFC').replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ')
    .split(/(\s+|,|-)/).map((part) => {
      if (!part || /^(\s+|,|-)$/.test(part)) return part;
      return part.length === 2 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1).toLowerCase();
    }).join('');
}

function cacheLocationKey(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ').trim();
}

function loadCache(): Cache {
  try {
    const serialized = localStorage.getItem(STORAGE_KEY);
    if (!serialized) return {};
    const parsed: unknown = JSON.parse(serialized);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Cache : {};
  } catch {
    return {};
  }
}

function saveCache(cache: Cache) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cache)); } catch { /* Cache remains available in memory. */ }
}

async function onePerSecond<T>(request: () => Promise<T>): Promise<T> {
  const task = requestQueue.then(async () => {
    const wait = Math.max(0, 1000 - (Date.now() - lastRequestAt));
    if (wait) await new Promise<void>((resolve) => window.setTimeout(resolve, wait));
    lastRequestAt = Date.now();
    return request();
  });
  requestQueue = task.then(() => undefined, () => undefined);
  return task;
}

export class NominatimGeocodingProvider implements GeocodingProvider {
  readonly cacheId: string;
  constructor(private readonly endpoint: string) {
    this.cacheId = endpoint;
  }

  async geocode(normalizedLocation: string): Promise<Coordinates | null> {
    if (!this.endpoint) throw new Error('Provedor de geocodificação não configurado.');
    const url = new URL(this.endpoint);
    url.search = new URLSearchParams({
      q: normalizedLocation,
      countrycodes: 'br',
      format: 'json',
      limit: '1',
    }).toString();
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      referrer: `${window.location.origin}/territorio`,
      referrerPolicy: 'unsafe-url',
    });
    if (!response.ok) throw new Error(`Geocodificação indisponível (HTTP ${response.status}).`);
    const results: unknown = await response.json();
    if (!Array.isArray(results) || !results.length) return null;
    const first = results[0] as NominatimResult;
    const lat = Number(first.lat);
    const lng = Number(first.lon);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  }
}

const defaultEndpoint = import.meta.env.VITE_NOMINATIM_ENDPOINT ?? '';
export const defaultGeocodingProvider = new NominatimGeocodingProvider(defaultEndpoint);

export async function geocodeLocation(local: string, provider: GeocodingProvider = defaultGeocodingProvider): Promise<Coordinates | null> {
  const normalized = normalizeDisplayName(local);
  if (!normalized) return null;
  if (!provider.cacheId) throw new Error('Provedor de geocodificação não configurado.');
  const key = `${provider.cacheId}|${cacheLocationKey(normalized)}`;
  if (memoryCache.has(key)) return memoryCache.get(key) ?? null;
  if (pending.has(key)) return pending.get(key)!;

  const cache = loadCache();
  if (Object.prototype.hasOwnProperty.call(cache, key)) {
    memoryCache.set(key, cache[key]);
    return cache[key];
  }

  const request = onePerSecond(() => provider.geocode(normalized)).then((result) => {
    memoryCache.set(key, result);
    cache[key] = result;
    saveCache(cache);
    return result;
  }).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}
