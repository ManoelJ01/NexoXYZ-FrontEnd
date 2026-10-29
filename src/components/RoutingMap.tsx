import { useEffect } from 'react';
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import type { RoutePlan } from '../types';

const BRAZIL_CENTER: [number, number] = [-14.2, -51.9];
const BRAZIL_BOUNDS: [[number, number], [number, number]] = [[-34.5, -75.0], [6.0, -28.0]];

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

function RouteFocus({ route }: { route: RoutePlan | null }) {
  const map = useMap();
  useEffect(() => {
    if (!route?.geometry || route.geometry.length < 2) return;
    map.fitBounds(route.geometry.map(([lng, lat]) => [lat, lng] as [number, number]), { padding: [28, 28], maxZoom: 11 });
  }, [map, route?.id, route?.updatedAt]);
  return null;
}

export function RoutingMap({ route = null, compact = false }: { route?: RoutePlan | null; compact?: boolean }) {
  const positions = route?.geometry?.map(([lng, lat]) => [lat, lng] as [number, number]) ?? [];
  return <div className={`map-surface leaflet-surface routing-map ${compact ? 'compact' : ''}`}>
    <MapContainer center={BRAZIL_CENTER} zoom={4} minZoom={3} maxZoom={18} maxBounds={BRAZIL_BOUNDS} maxBoundsViscosity={0.85} zoomSnap={0.25} className="leaflet-map">
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' noWrap />
      <MapSizeObserver /><RouteFocus route={route} />
      {positions.length > 1 && <Polyline positions={positions} pathOptions={{ color: '#0d9e88', weight: 5, opacity: 0.85 }} />}
      {route && <>
        <CircleMarker center={[route.originCoordinates.lat, route.originCoordinates.lng]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: '#198754', fillOpacity: 1 }}>
          <Popup><strong>Origem</strong><br />{route.origin}</Popup>
        </CircleMarker>
        <CircleMarker center={[route.destinationCoordinates.lat, route.destinationCoordinates.lng]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: '#c83f4b', fillOpacity: 1 }}>
          <Popup><strong>Destino</strong><br />{route.destination}</Popup>
        </CircleMarker>
        {route.tolls.filter((toll) => toll.isCurrent && toll.latitude != null && toll.longitude != null).map((toll) => <CircleMarker key={toll.id} center={[toll.latitude!, toll.longitude!]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: '#a47b39', fillOpacity: 1 }}>
          <Popup><strong>{toll.name}</strong><br />{toll.amount == null ? 'Sem tarifa disponível' : `Estimativa: R$ ${toll.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}<br />Estimativa interna; tarifa oficial não consultada.</Popup>
        </CircleMarker>)}
      </>}
    </MapContainer>
    <div className="map-approximation">Geometria retornada pelo serviço de roteamento. Custos de pedágio previstos internamente; tarifas oficiais não consultadas. Rastreamento real não configurado.</div>
  </div>;
}
