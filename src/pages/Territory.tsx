import { useEffect, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { LocateFixed, MapPin, TriangleAlert, Truck } from 'lucide-react';
import type { Vehicle } from '../types';
import { useStore } from '../services/store';
import { geocodeLocation, type Coordinates } from '../services/geocodeLocation';
import { PageTitle, Panel, Badge, Empty } from '../components/UI';
import { alerts } from '../algorithms/operations';
import 'leaflet/dist/leaflet.css';

const BRAZIL_CENTER: [number, number] = [-14.235, -51.925];
const BRAZIL_BOUNDS: [[number, number], [number, number]] = [[-34.0, -74.0], [5.5, -34.5]];
const INITIAL_ZOOM = 3.5;
type LocationState = { kind: 'located'; coordinates: Coordinates } | { kind: 'missing' | 'error' };
type VehicleWithGps = Vehicle & { latitude?: number; longitude?: number };

function directCoordinates(vehicle: Vehicle): Coordinates | null {
  const source = vehicle as VehicleWithGps;
  const { latitude, longitude } = source;
  if (typeof latitude !== 'number' || typeof longitude !== 'number' || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const inBrazil = latitude >= -34.5 && latitude <= 5.8 && longitude >= -74.5 && longitude <= -34;
  return inBrazil ? { lat: latitude, lng: longitude } : null;
}

function RecenterButton() {
  const map = useMap();
  return <button className="map-recenter" type="button" onClick={() => map.fitBounds(BRAZIL_BOUNDS, { padding: [12, 12], maxZoom: INITIAL_ZOOM })}>
    <LocateFixed size={16} /> Brasil
  </button>;
}

function markerColor(status: string, critical: boolean) {
  if (critical) return '#dc4b57';
  return status === 'Disponível' ? '#159a7c' : '#d59a27';
}

function offsetCoordinates(coordinates: Coordinates, index: number, count: number): [number, number] {
  if (count < 2) return [coordinates.lat, coordinates.lng];
  const angle = (2 * Math.PI * index) / count;
  const radius = 0.015 * (1 + Math.floor(index / 8));
  return [coordinates.lat + Math.sin(angle) * radius, coordinates.lng + Math.cos(angle) * radius];
}

export function Territory() {
  const { data } = useStore();
  const [selected, setSelected] = useState(data.vehicles[0]?.id || '');
  const [status, setStatus] = useState('Todos');
  const [locations, setLocations] = useState<Record<string, LocationState>>({});
  const [geocoding, setGeocoding] = useState(false);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const active = useMemo(() => alerts(data).filter((alert) => !alert.resolvedAt), [data]);
  const rows = useMemo(() => data.vehicles.filter((vehicle) =>
    status === 'Todos' ||
    (status === 'Com ocorrências' && active.some((alert) => alert.vehicleId === vehicle.id)) ||
    vehicle.status === status,
  ), [active, data.vehicles, status]);

  useEffect(() => {
    let cancelled = false;
    setGeocoding(true);
    setLocations((previous) => {
      const next = { ...previous };
      rows.forEach((vehicle) => { delete next[vehicle.id]; });
      return next;
    });
    const resolveLocations = async () => {
      const results = await Promise.all(rows.map(async (vehicle): Promise<[string, LocationState]> => {
        const direct = directCoordinates(vehicle);
        if (direct) return [vehicle.id, { kind: 'located', coordinates: direct }];
        if (!vehicle.city.trim()) return [vehicle.id, { kind: 'missing' }];
        try {
          const coordinates = await geocodeLocation(vehicle.city);
          return [vehicle.id, coordinates ? { kind: 'located', coordinates } : { kind: 'missing' }];
        } catch {
          return [vehicle.id, { kind: 'error' }];
        }
      }));
      if (!cancelled) setLocations((previous) => ({ ...previous, ...Object.fromEntries(results) }));
      if (!cancelled) setGeocoding(false);
    };
    void resolveLocations();
    return () => { cancelled = true; };
  }, [rows]);

  const visibleLocations = rows.flatMap((vehicle) => {
    const location = locations[vehicle.id];
    return location?.kind === 'located' ? [{ vehicle, coordinates: location.coordinates }] : [];
  });
  const cityCounts = new Map<string, number>();
  for (const item of visibleLocations) {
    const key = `${item.coordinates.lat.toFixed(5)},${item.coordinates.lng.toFixed(5)}`;
    cityCounts.set(key, (cityCounts.get(key) ?? 0) + 1);
  }
  const cityIndices = new Map<string, number>();
  const selectedVehicle = data.vehicles.find((vehicle) => vehicle.id === selected);
  const related = data.trips.find((trip) => trip.vehicleId === selected && ['Em andamento', 'Parada'].includes(trip.status));
  const occurrences = active.filter((alert) => alert.vehicleId === selected);
  const unlocated = rows.filter((vehicle) => locations[vehicle.id]?.kind === 'missing' || locations[vehicle.id]?.kind === 'error');
  const hasGeocodeError = unlocated.some((vehicle) => locations[vehicle.id]?.kind === 'error');

  return <>
    <PageTitle eyebrow="CONTEXTO TERRITORIAL" title="Visão territorial" description="Posições aproximadas a partir da cidade cadastrada; não representam GPS em tempo real." />
    <div className="territory-layout">
      <Panel title="Distribuição da frota" description={`${visibleLocations.length} veículos visíveis no mapa`} action={<select className="filter-select" aria-label="Filtrar mapa" value={status} onChange={(event) => setStatus(event.target.value)}>{['Todos', 'Com ocorrências', 'Em viagem', 'Parado', 'Disponível', 'Em manutenção', 'Inativo'].map((item) => <option key={item}>{item}</option>)}</select>}>
        <div className="map-surface leaflet-surface">
          <MapContainer center={BRAZIL_CENTER} zoom={INITIAL_ZOOM} minZoom={3} maxZoom={18} maxBounds={BRAZIL_BOUNDS} maxBoundsViscosity={0.85} zoomSnap={0.25} className="leaflet-map">
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' noWrap eventHandlers={{ tileerror: () => setTilesUnavailable(true) }} />
            <RecenterButton />
            {visibleLocations.map(({ vehicle, coordinates }) => {
              const key = `${coordinates.lat.toFixed(5)},${coordinates.lng.toFixed(5)}`;
              const count = cityCounts.get(key) ?? 1;
              const index = cityIndices.get(key) ?? 0;
              cityIndices.set(key, index + 1);
              const position = offsetCoordinates(coordinates, index, count);
              const critical = active.some((alert) => alert.vehicleId === vehicle.id && alert.severity === 'Crítico');
              return <CircleMarker key={vehicle.id} center={position} radius={selected === vehicle.id ? 10 : 7} pathOptions={{ color: '#fff', weight: 2, fillColor: markerColor(vehicle.status, critical), fillOpacity: 1 }} eventHandlers={{ click: () => setSelected(vehicle.id) }}>
                <Tooltip>{vehicle.plate}</Tooltip>
              </CircleMarker>;
            })}
          </MapContainer>
          {geocoding && <div className="map-message">Geocodificando localidades…</div>}
          <div className="map-approximation">Posições aproximadas por cidade</div>
        </div>
        <div className="map-legend"><span><i className="legend-dot green" />Disponível</span><span><i className="legend-dot yellow" />Outros status</span><span><i className="legend-dot red" />Ocorrência crítica</span></div>
        {tilesUnavailable && <p className="map-note" role="status">Mapa-base indisponível; tente novamente mais tarde.</p>}
        {hasGeocodeError && <p className="map-note" role="status">Não foi possível localizar algumas cidades. Confira o serviço de geocodificação.</p>}
        {!!unlocated.length && <p className="map-note">{unlocated.length} veículo(s) sem localização; não foram posicionados no mapa.</p>}
      </Panel>
      <div className="territory-side">
        <Panel title="Veículo selecionado" description="Clique em um marcador ou veículo para consultar">
          {selectedVehicle ? <>
            <div className="selected-vehicle"><span><Truck size={26} /></span><div><h3>{selectedVehicle.plate}</h3><p className="muted small">{selectedVehicle.model}</p></div></div>
            <div className="detail-item"><small>Localização cadastrada</small><strong><MapPin size={15} /> {selectedVehicle.city || 'Sem localização'}</strong></div>
            <div className="detail-item"><small>Status operacional</small><Badge>{selectedVehicle.status}</Badge></div>
            <div className="detail-item"><small>Viagem relacionada</small><strong>{related ? `${related.id} · ${related.destination}` : 'Sem viagem ativa'}</strong></div>
            <h3 className="section-heading">Ocorrências neste veículo</h3>
            {occurrences.map((alert) => <div key={alert.id} className="map-alert"><TriangleAlert size={17} /><div><strong>{alert.kind}</strong><p>{alert.action}</p><Badge>{alert.severity}</Badge></div></div>)}
            {!occurrences.length && <Empty text="Nenhuma ocorrência aberta." />}
            <Link to="/alertas" className="secondary full">Consultar diagnósticos</Link>
          </> : <Empty text="Cadastre veículos para visualizar no mapa." />}
        </Panel>
        <Panel title="Veículos no mapa" description={`${unlocated.length} sem localização`}>
          <div className="map-vehicle-list">{rows.map((vehicle) => <button key={vehicle.id} className={selected === vehicle.id ? 'active' : ''} onClick={() => setSelected(vehicle.id)}>
            <strong>{vehicle.plate}</strong><span>{vehicle.city || 'Sem localização'}</span><Badge>{vehicle.status}</Badge>
            {locations[vehicle.id]?.kind === 'error' && <small className="map-location-error">Falha ao localizar</small>}
            {locations[vehicle.id]?.kind === 'missing' && <small className="map-location-error">Sem localização</small>}
          </button>)}</div>
          {!rows.length && <Empty />}
        </Panel>
      </div>
    </div>
  </>;
}
