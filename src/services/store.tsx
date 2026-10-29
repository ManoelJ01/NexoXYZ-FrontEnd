import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Data, Role, TripStatus } from '../types';
import type { PermissionSection } from '../types';
import { permission } from './permissions';
import { api, session, type Session } from './api';
const emptyData: Data = {
  version: 1, vehicles: [], drivers: [], trips: [], fuels: [],
  maintenances: [], resolved: {}, history: [],
  settings: { stopHours: 2, consumptionTolerance: 15, nearKm: 2000 },
};
export const uid = (prefix: string) =>
  `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
export function changeTrip(
  d: Data,
  id: string,
  status: TripStatus,
  now = new Date(),
  endKm?: number,
  consumed?: number,
): Data {
  const t = d.trips.find((t) => t.id === id);
  if (!t) throw Error('Viagem não encontrada.');
  const permitted: Record<TripStatus, TripStatus[]> = {
    Planejada: ['Em andamento', 'Cancelada'],
    'Em andamento': ['Parada', 'Concluída'],
    Parada: ['Em andamento', 'Concluída'],
    Concluída: [],
    Cancelada: [],
  };
  if (!permitted[t.status].includes(status))
    throw Error('Mudança de status inválida.');
  const v = d.vehicles.find((v) => v.id === t.vehicleId);
  if (!v) throw Error('Veículo não encontrado.');
  if (
    t.status === 'Planejada' &&
    status === 'Em andamento' &&
    (v.status !== 'Disponível' ||
      d.trips.some(
        (other) =>
          other.id !== id &&
          other.driverId === t.driverId &&
          ['Em andamento', 'Parada'].includes(other.status),
      ))
  )
    throw Error('Veículo ou motorista indisponível.');
  if (
    status === 'Concluída' &&
    (!endKm || endKm <= t.startKm || !consumed || consumed <= 0)
  )
    throw Error(
      'Informe km final maior que o inicial e litros efetivamente consumidos.',
    );
  const timestamp = now.toISOString();
  const trips = d.trips.map((trip) => {
    if (trip.id !== id) return trip;
    let stops = trip.stops.map((s) => ({ ...s }));
    if (trip.status === 'Parada' && status !== 'Parada')
      stops = stops.map((s) => (s.end ? s : { ...s, end: timestamp }));
    if (status === 'Parada')
      stops.push({
        start: timestamp,
        end: '',
        reason: 'Parada registrada pela operação',
      });
    return {
      ...trip,
      status,
      departure:
        trip.status === 'Planejada' && status === 'Em andamento'
          ? timestamp
          : trip.departure,
      startKm:
        trip.status === 'Planejada' && status === 'Em andamento'
          ? v.km
          : trip.startKm,
      stoppedAt: status === 'Parada' ? timestamp : '',
      arrival: status === 'Concluída' ? timestamp : trip.arrival,
      endKm: status === 'Concluída' ? endKm! : trip.endKm,
      consumedLiters: status === 'Concluída' ? consumed! : trip.consumedLiters,
      stops,
    };
  });
  return {
    ...d,
    trips,
    vehicles: d.vehicles.map((vehicle) =>
      vehicle.id !== v.id || status === 'Cancelada'
        ? vehicle
        : {
            ...vehicle,
            status:
              status === 'Concluída'
                ? 'Disponível'
                : status === 'Parada'
                  ? 'Parado'
                  : 'Em viagem',
            km:
              status === 'Concluída'
                ? Math.max(vehicle.km, endKm!)
                : vehicle.km,
          },
    ),
  };
}
interface Store {
  data: Data;
  ready: boolean;
  canWrite: (section: 'vehicles' | 'drivers' | 'trips' | 'fuels' | 'maintenances' | 'alerts' | 'settings') => boolean;
  canView: (section: PermissionSection) => boolean;
  update: (fn: (d: Data) => Data) => Promise<boolean>;
  role: Role | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  notice: string;
  notify: (s: string) => void;
}
const Context = createContext<Store>(null!);
export function Provider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(emptyData);
  const [role, setRole] = useState<Role | null>(() => (session()?.role as Role) || null);
  const [ready, setReady] = useState(false);
  const revision = useRef(0);
  const latest = useRef(data);
  const queue = useRef(Promise.resolve());
  const [notice, setNotice] = useState('');
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const unauthorized = () => { setRole(null); setReady(false); setNotice('Sessão expirada. Entre novamente.'); };
    window.addEventListener('nexo:unauthorized', unauthorized);
    return () => window.removeEventListener('nexo:unauthorized', unauthorized);
  }, []);
  useEffect(() => {
    if (!session()) return;
    api<{ revision: number; data: Data }>('/state').then((state) => {
      revision.current = state.revision;
      latest.current = state.data;
      setData(state.data);
      setReady(true);
    }).catch((e) => { setRole(null); setNotice(`Falha ao carregar dados: ${e.message}`); });
  }, []);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(id);
  }, [notice]);
  return (
    <Context.Provider
      value={{
        data,
        ready,
        canWrite: (section) => {
          if (!role) return false;
          if (section === 'settings') return role === 'Administrador';
          const module: PermissionSection = section === 'fuels' ? 'finance' : section === 'maintenances' ? 'maintenance' : section;
          return permission(data, role, module).write;
        },
        canView: (section) => !!role && permission(data, role, section).view,
        update: (fn) => {
          const next = fn(latest.current);
          latest.current = next;
          setData(next);
          const attempt = queue.current.then(async () => {
            const saved = await api<{ revision: number; data: Data }>('/state', {
              method: 'PUT', body: JSON.stringify({ revision: revision.current, data: next }),
            });
            revision.current = saved.revision;
          });
          queue.current = attempt.catch(async (e) => {
            setNotice(`Alteração não salva: ${e.message}`);
            try {
              const state = await api<{ revision: number; data: Data }>('/state');
              revision.current = state.revision;
              latest.current = state.data;
              setData(state.data);
            } catch {}
          });
          return attempt.then(() => true).catch(() => false);
        },
        role,
        login: async (email, password) => {
          const result = await api<Session>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
          sessionStorage.setItem('nexo-session', JSON.stringify(result));
          const state = await api<{ revision: number; data: Data }>('/state');
          revision.current = state.revision;
          latest.current = state.data;
          setData(state.data);
          setReady(true);
          setRole(result.role as Role);
        },
        logout: () => {
          sessionStorage.removeItem('nexo-session');
          setRole(null);
          setReady(false);
        },
        notice,
        notify: setNotice,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useStore = () => useContext(Context);
