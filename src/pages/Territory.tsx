import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LocateFixed, MapPin, Truck } from 'lucide-react';
import { useStore } from '../services/store';
import { api } from '../services/api';
import type { RoutePlan, Trip } from '../types';
import { PageTitle, Panel, Badge, Empty } from '../components/UI';
import { RoutingMap } from '../components/RoutingMap';
import 'leaflet/dist/leaflet.css';

const money = (value: number | null) => value == null ? 'Indisponível' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
const dateTime = (value: string) => value ? new Date(value).toLocaleString('pt-BR') : 'Não informado';
const activeFirst = (items: Trip[]) => [...items].sort((a, b) => {
  const score = (status: Trip['status']) => status === 'Em andamento' ? 0 : status === 'Parada' ? 1 : status === 'Planejada' ? 2 : 3;
  return score(a.status) - score(b.status) || a.departure.localeCompare(b.departure);
});

export function Territory() {
  const { data } = useStore();
  const [routes, setRoutes] = useState<RoutePlan[]>([]);
  const [vehicleId, setVehicleId] = useState('');
  const [tripId, setTripId] = useState('');
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [error, setError] = useState('');

  const selectedVehicle = data.vehicles.find((vehicle) => vehicle.id === vehicleId) ?? null;
  const vehicleTrips = useMemo(() => activeFirst(data.trips.filter((trip) => trip.vehicleId === vehicleId && trip.status !== 'Cancelada')),
    [data.trips, vehicleId]);
  const selectedTrip = vehicleTrips.find((trip) => trip.id === tripId) ?? vehicleTrips[0] ?? null;
  const selectedRoute = routes.find((route) => route.linkedTripId === selectedTrip?.id) ?? null;

  const loadRoutes = useCallback(async () => {
    const result = await api<RoutePlan[]>('/routes');
    setRoutes(result);
    return result;
  }, []);
  useEffect(() => { void loadRoutes().catch(() => setError('Não foi possível carregar as rotas salvas.')); }, [loadRoutes]);
  useEffect(() => {
    if (vehicleId && !data.vehicles.some((vehicle) => vehicle.id === vehicleId)) setVehicleId('');
  }, [data.vehicles, vehicleId]);
  useEffect(() => {
    if (!vehicleId && data.vehicles.length) setVehicleId(data.vehicles[0].id);
  }, [data.vehicles, vehicleId]);
  useEffect(() => {
    if (vehicleTrips.length && !vehicleTrips.some((trip) => trip.id === tripId)) setTripId(vehicleTrips[0].id);
    if (!vehicleTrips.length) setTripId('');
  }, [vehicleTrips, tripId]);

  const selectTrip = useCallback(async (trip: Trip) => {
    setTripId(trip.id);
    setError('');
    const saved = routes.find((route) => route.linkedTripId === trip.id);
    const truck = data.vehicles.find((vehicle) => vehicle.id === trip.vehicleId);
    if (saved && saved.origin === trip.origin && saved.destination === trip.destination && saved.axleCount === (truck?.axleCount ?? 0)
        && !['PENDING', 'UNAVAILABLE', 'LEGACY_UNVERIFIED'].includes(saved.tollStatus)) return;
    setLoadingRoute(true);
    try {
      const route = await api<RoutePlan>(`/routes/trips/${encodeURIComponent(trip.id)}/estimate`, { method: 'POST' });
      setRoutes((previous) => [route, ...previous.filter((item) => item.id !== route.id)]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível calcular a rota desta viagem.');
    } finally { setLoadingRoute(false); }
  }, [data.vehicles, routes]);

  const driver = selectedTrip ? data.drivers.find((item) => item.id === selectedTrip.driverId) : null;
  const routeValid = !!selectedRoute && selectedRoute.geometry.length > 1;
  const trucksWithoutGps = data.vehicles.filter((vehicle) => vehicle.status !== 'Inativo');

  return <div className="territory-page">
    <PageTitle eyebrow="MAPA E VIAGENS" title="Território e rastreamento" description="Rotas e custos vinculados às viagens cadastradas. As posições GPS só aparecem quando uma fonte real estiver conectada." />
    <div className="territory-layout route-territory-layout">
      <Panel title="Mapa de viagens" description="OpenStreetMap · geometria rodoviária do serviço de roteamento">
        {routeValid ? <RoutingMap route={selectedRoute} trip={selectedTrip} vehicle={selectedVehicle} /> : <div className="map-empty-state"><MapPin size={28} /><strong>{loadingRoute ? 'Calculando a rota…' : selectedTrip ? 'Rota sem geometria disponível' : 'Selecione uma viagem para exibir o mapa'}</strong><span>{loadingRoute ? 'O resultado será associado automaticamente à viagem.' : error || 'Não desenhamos linhas de origem a destino sem uma rota válida retornada pelo serviço.'}</span></div>}
        <div className="map-legend"><span><i className="legend-dot green" />Origem</span><span><i className="legend-dot red" />Destino</span><span><i className="legend-dot toll" aria-hidden="true">▣</i>Pedágio</span></div>
      </Panel>
      <div className="territory-side">
        <Panel title="Veículos" description="Selecione um caminhão para consultar suas viagens">
          {trucksWithoutGps.length ? <div className="map-vehicle-list">
            {trucksWithoutGps.map((truck) => <button key={truck.id} className={vehicleId === truck.id ? 'active' : ''} onClick={() => { setVehicleId(truck.id); setError(''); }}>
              <strong><Truck size={15} /> {truck.plate} · {truck.model}</strong><span>{truck.status}</span>
              <small>Rastreamento real não configurado · sem posição GPS disponível</small>
            </button>)}
          </div> : <Empty text="Não há veículos cadastrados." />}
        </Panel>
        <Panel title="Viagens do veículo" description={selectedVehicle ? `${selectedVehicle.plate} · ${selectedVehicle.model}` : 'Escolha um veículo'}>
          {vehicleTrips.length > 1 && <label className="field">Selecionar viagem
            <select value={selectedTrip?.id ?? ''} onChange={(event) => { const trip = vehicleTrips.find((item) => item.id === event.target.value); if (trip) void selectTrip(trip); }}>
              {vehicleTrips.map((trip) => <option key={trip.id} value={trip.id}>{trip.id} · {trip.origin} → {trip.destination} · {trip.status}</option>)}
            </select>
          </label>}
          {!selectedTrip ? <Empty text="Este caminhão não possui viagens ativas ou futuras." /> : <>
            <div className="trip-route-summary">
              <div className="detail-item"><small>Origem</small><strong>{selectedTrip.origin}</strong></div>
              <div className="detail-item"><small>Destino</small><strong>{selectedTrip.destination}</strong></div>
              <div className="detail-item"><small>Motorista</small><strong>{driver?.name ?? 'Não informado'}</strong></div>
              <div className="detail-item"><small>Veículo</small><strong>{selectedVehicle?.plate} · {selectedVehicle?.model}</strong></div>
              <div className="detail-item"><small>Status</small><strong><Badge>{selectedTrip.status}</Badge></strong></div>
              <div className="detail-item"><small>Saída · previsão</small><strong>{dateTime(selectedTrip.departure)} · {dateTime(selectedTrip.expected)}</strong></div>
              <div className="detail-item"><small>Distância rodoviária</small><strong>{routeValid ? `${(selectedRoute.distanceMeters / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km` : 'Indisponível'}</strong></div>
              <div className="detail-item"><small>Pedágio estimado</small><strong>{selectedRoute?.tollStatus === 'ESTIMATED' ? money(selectedRoute.tollTotal) : 'Pendente'}</strong></div>
            </div>
            {selectedRoute?.tollStatus === 'ESTIMATED'
              ? <p className="route-estimate-note">Estimativa interna pelo percurso e eixos; tarifa oficial não consultada.</p>
              : <p className="map-note">{selectedRoute?.estimateMessage ?? 'Geometria e estimativa serão obtidas automaticamente quando a viagem for cadastrada.'}</p>}
            {(!selectedRoute || ['PENDING', 'UNAVAILABLE', 'LEGACY_UNVERIFIED'].includes(selectedRoute.tollStatus)) && <button className="secondary full" disabled={loadingRoute} onClick={() => void selectTrip(selectedTrip)}>{loadingRoute ? 'Atualizando rota…' : 'Atualizar rota desta viagem'}</button>}
            {selectedRoute && <p className="map-note">Última posição: sem dados de rastreamento. Não há coordenadas GPS recebidas para este veículo.</p>}
          </>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {loadingRoute && <p className="map-note">Atualizando rota a partir dos dados desta viagem…</p>}
          {selectedTrip && <Link to="/viagens" className="secondary full"><LocateFixed size={16} /> Abrir gestão da viagem</Link>}
        </Panel>
      </div>
    </div>
  </div>;
}
