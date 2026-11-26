import { useEffect, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import { divIcon } from 'leaflet';
import { api } from '../services/api';
import type { RoutePlan, RouteTollLocation, Trip, Vehicle } from '../types';

const BRAZIL_CENTER: [number, number] = [-14.2, -51.9];
const BRAZIL_BOUNDS: [[number, number], [number, number]] = [[-34.5, -75.0], [6.0, -28.0]];
const formatDate = (value: number) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(value);
const formatDuration = (seconds: number) => {
  const minutes = Math.max(0, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}min` : `${minutes}min`;
};

function distanceMeters(a: [number, number], b: [number, number]) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(b[0] - a[0]);
  const dLng = radians(b[1] - a[1]);
  const lat1 = radians(a[0]);
  const lat2 = radians(b[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

type ReverseLocation = { city: string | null; state: string | null };
const locationCache = new Map<string, { value: string; expiresAt: number }>();
const pendingLocations = new Map<string, Promise<string>>();

function cityForPoint(position: [number, number]) {
  const key = `${position[0].toFixed(4)},${position[1].toFixed(4)}`;
  const cached = locationCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);
  const pending = pendingLocations.get(key);
  if (pending) return pending;
  const request = api<ReverseLocation>(`/routes/reverse-geocode?lat=${position[0]}&lon=${position[1]}`)
    .then((result) => result.city && result.state ? `${result.city} - ${result.state}` : 'Localização indisponível')
    .catch(() => 'Localização indisponível')
    .then((value) => {
      locationCache.set(key, { value, expiresAt: Date.now() + (value === 'Localização indisponível' ? 120_000 : 86_400_000) });
      pendingLocations.delete(key);
      return value;
    });
  pendingLocations.set(key, request);
  return request;
}

function MapSizeObserver() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(map.getContainer());
    map.invalidateSize({ pan: false });
    return () => observer.disconnect();
  }, [map]);
  return null;
}

const tollIcon = divIcon({
  className: 'toll-marker-icon',
  html: '<span role="img" aria-label="Pedágio" title="Pedágio"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 26h22M8 26V9h16v17M12 9V5h8v4M12 14h8M12 18h8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 9 6 5M22 9l4-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></span>',
  iconSize: [34, 34], iconAnchor: [17, 31],
});

function TollMarkers({ routeId }: { routeId: string }) {
  const [tolls, setTolls] = useState<RouteTollLocation[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    let active = true;
    setTolls([]); setStatus('loading');
    void api<RouteTollLocation[]>(`/tolls/routes/${encodeURIComponent(routeId)}`)
      .then((result) => { if (active) { setTolls(result); setStatus('ready'); } })
      .catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [routeId]);
  return <>
    {tolls.map((toll) => <Marker key={toll.id} position={[toll.latitude, toll.longitude]} icon={tollIcon}>
      <Popup>
        <strong>{toll.name}</strong><br />
        {toll.road && <>{toll.road}{toll.km ? ` · km ${toll.km}` : ''}<br /></>}
        {toll.sphere && <>Esfera: {toll.sphere.toLowerCase()}<br /></>}
        {toll.concessionaire && <>Concessionária: {toll.concessionaire}<br /></>}
        {toll.direction && <>Sentido: {toll.direction}<br /></>}
        {toll.tariffCategory1 != null && <>Tarifa categoria 1: {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(toll.tariffCategory1)}<br /></>}
        Fonte: <a href={toll.sourceUrl} target="_blank" rel="noreferrer">{toll.source}</a>
      </Popup>
    </Marker>)}
    <div className="toll-map-status" role="status" aria-live="polite">
      {status === 'loading' ? 'Consultando pedágios…' : status === 'error' ? 'Pedágios indisponíveis no momento.' : tolls.length === 0 ? 'Nenhum pedágio cadastrado para esta rota.' : ''}
    </div>
  </>;
}

function RouteFocus({ route }: { route: RoutePlan | null }) {
  const map = useMap();
  useEffect(() => {
    if (!route?.geometry || route.geometry.length < 2) return;
    map.fitBounds(route.geometry.map(([lng, lat]) => [lat, lng] as [number, number]), { padding: [28, 28], maxZoom: 11 });
  }, [map, route?.id, route?.updatedAt]);
  return null;
}

function RouteInteractions({ route, trip, vehicle, positions }: {
  route: RoutePlan;
  trip: Trip | null;
  vehicle: Vehicle | null;
  positions: [number, number][];
}) {
  const [selected, setSelected] = useState<{ position: [number, number]; fraction: number; location: string } | null>(null);
  const lengths = useMemo(() => {
    const segments = positions.slice(1).map((point, index) => distanceMeters(positions[index], point));
    const total = segments.reduce((sum, value) => sum + value, 0);
    return { segments, total };
  }, [positions]);

  useEffect(() => { setSelected(null); }, [route.id]);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    void cityForPoint(selected.position).then((location) => {
      if (active) setSelected((current) => current ? { ...current, location } : current);
    });
    return () => { active = false; };
  }, [selected?.position[0], selected?.position[1]]);

  const gpsAvailable = trip?.status === 'Em andamento' || trip?.status === 'Parada';
  const gpsPosition: [number, number] | null = gpsAvailable && vehicle?.lat != null && vehicle.lng != null
    ? [vehicle.lat, vehicle.lng]
    : null;
  const gpsFraction = useMemo(() => {
    if (!gpsPosition || lengths.total <= 0) return null;
    let traveled = 0;
    let closest = { distance: Number.POSITIVE_INFINITY, fraction: 0 };
    lengths.segments.forEach((segmentLength, index) => {
      const distance = distanceMeters(gpsPosition, positions[index]);
      if (distance < closest.distance) closest = { distance, fraction: lengths.total ? traveled / lengths.total : 0 };
      traveled += segmentLength;
    });
    const lastDistance = distanceMeters(gpsPosition, positions.at(-1)!);
    if (lastDistance < closest.distance) closest = { distance: lastDistance, fraction: 1 };
    return closest.distance < 5000 ? closest.fraction : null;
  }, [gpsPosition, lengths, positions]);

  const showPoint = (position: [number, number], fraction: number) =>
    setSelected({ position, fraction, location: 'Identificando localização...' });
  const departureMs = trip ? Date.parse(trip.departure) : Number.NaN;
  const expectedMs = trip ? Date.parse(trip.expected) : Number.NaN;
  const durationSeconds = Number(route.durationSeconds);
  const hasForecast = Number.isFinite(departureMs) && durationSeconds > 0;
  const selectedEta = selected && hasForecast
    ? gpsFraction != null && gpsFraction <= selected.fraction
      ? Date.now() + durationSeconds * ((selected.fraction - gpsFraction) / Math.max(0.001, 1 - gpsFraction)) * 1000
      : gpsFraction != null
        ? departureMs + durationSeconds * selected.fraction * 1000
        : departureMs + durationSeconds * selected.fraction * 1000
    : null;
  const checkpointSchedule = selected && Number.isFinite(expectedMs) && Number.isFinite(departureMs)
    ? departureMs + (expectedMs - departureMs) * selected.fraction
    : null;
  const isLate = selectedEta != null && checkpointSchedule != null && selectedEta > checkpointSchedule;
  const alreadyPassed = selected != null && gpsFraction != null && selected.fraction < gpsFraction;

  return <>
    <Polyline
      positions={positions}
      pathOptions={{ color: '#0d9e88', weight: 5, opacity: 0.85 }}
      eventHandlers={{ click: (event) => {
        const clicked = event as typeof event & { latlng: { lat: number; lng: number } };
        let traveled = 0;
        let closest = { distance: Number.POSITIVE_INFINITY, fraction: 0, position: positions[0] };
        lengths.segments.forEach((segment, index) => {
          const a = positions[index], b = positions[index + 1];
          const latScale = 110_540;
          const lngScale = 111_320 * Math.cos(clicked.latlng.lat * Math.PI / 180);
          const ax = (a[1] - clicked.latlng.lng) * lngScale, ay = (a[0] - clicked.latlng.lat) * latScale;
          const bx = (b[1] - clicked.latlng.lng) * lngScale, by = (b[0] - clicked.latlng.lat) * latScale;
          const dx = bx - ax, dy = by - ay, lengthSquared = dx * dx + dy * dy;
          const within = lengthSquared ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared)) : 0;
          const position: [number, number] = [a[0] + (b[0] - a[0]) * within, a[1] + (b[1] - a[1]) * within];
          const distance = distanceMeters([clicked.latlng.lat, clicked.latlng.lng], position);
          if (distance < closest.distance) closest = {
            distance,
            fraction: lengths.total ? (traveled + segment * within) / lengths.total : 0,
            position,
          };
          traveled += segment;
        });
        showPoint(closest.position, closest.fraction);
      } }}
    />
    {selected && <Popup position={selected.position} autoPan={false} closeButton>
      <strong>Ponto da rota</strong><br />
      Localização: {selected.location}<br />
      {hasForecast && selectedEta != null ? <>
        Passagem prevista: {alreadyPassed ? 'ponto já ultrapassado' : formatDate(selectedEta)}<br />
        Tempo estimado desde a saída: {gpsFraction != null
          ? formatDuration(Math.max(0, (Date.now() - departureMs) / 1000))
          : formatDuration(durationSeconds * selected.fraction)}<br />
        Distância restante até o destino: {((Number(route.distanceMeters) * (1 - selected.fraction)) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km<br />
        {alreadyPassed
          ? <span>Status: ponto já ultrapassado</span>
          : checkpointSchedule != null
            ? <span className={isLate ? 'route-forecast-late' : 'route-forecast-ok'}>Status: {isLate ? 'Atrasado em relação à previsão da viagem' : 'No horário da previsão da viagem'}</span>
            : <span>Status: previsão indisponível</span>}
        {gpsFraction != null && <><br /><small>Previsão recalculada pela última posição cadastrada; trânsito em tempo real indisponível.</small></>}
      </> : <span>Horário de passagem indisponível: faltam dados de saída ou duração da rota.</span>}
    </Popup>}
  </>;
}

export function RoutingMap({ route = null, trip = null, vehicle = null, compact = false }: {
  route?: RoutePlan | null;
  trip?: Trip | null;
  vehicle?: Vehicle | null;
  compact?: boolean;
}) {
  const positions = route?.geometry?.map(([lng, lat]) => [lat, lng] as [number, number]) ?? [];
  return <div className={`map-surface leaflet-surface routing-map ${compact ? 'compact' : ''}`}>
    <MapContainer center={BRAZIL_CENTER} zoom={4} minZoom={3} maxZoom={18} maxBounds={BRAZIL_BOUNDS} maxBoundsViscosity={0.85} zoomSnap={0.25} className="leaflet-map">
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' noWrap />
      <MapSizeObserver /><RouteFocus route={route} />
      {positions.length > 1 && route && <RouteInteractions route={route} trip={trip} vehicle={vehicle} positions={positions} />}
      {route && <TollMarkers key={`${route.id}-${route.updatedAt}`} routeId={route.id} />}
      {route && <>
        <CircleMarker center={[route.originCoordinates.lat, route.originCoordinates.lng]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: '#198754', fillOpacity: 1 }}>
          <Popup><strong>Origem</strong><br />{route.origin}</Popup>
        </CircleMarker>
        <CircleMarker center={[route.destinationCoordinates.lat, route.destinationCoordinates.lng]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: '#c83f4b', fillOpacity: 1 }}>
          <Popup><strong>Destino</strong><br />{route.destination}</Popup>
        </CircleMarker>
      </>}
    </MapContainer>
  </div>;
}
