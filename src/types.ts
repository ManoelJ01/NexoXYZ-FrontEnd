export type Role =
  'Administrador' | 'Operação' | 'Manutenção' | 'Financeiro' | 'Diretoria';
export const roles: Role[] = [
  'Administrador',
  'Operação',
  'Manutenção',
  'Financeiro',
  'Diretoria',
];
export type VehicleStatus =
  'Disponível' | 'Em viagem' | 'Parado' | 'Em manutenção' | 'Inativo';
export interface Vehicle {
  id: string;
  plate: string;
  model: string;
  year: number;
  km: number;
  fuel: string;
  reference: number;
  status: VehicleStatus;
  lastServiceKm: number;
  interval: number;
  city: string;
  lat: number;
  lng: number;
}
export interface Driver {
  id: string;
  name: string;
  document: string;
  contact: string;
  active: boolean;
  vehicleId: string;
}
export type TripStatus =
  'Planejada' | 'Em andamento' | 'Parada' | 'Concluída' | 'Cancelada';
export interface Trip {
  id: string;
  origin: string;
  destination: string;
  vehicleId: string;
  driverId: string;
  departure: string;
  expected: string;
  arrival: string;
  startKm: number;
  endKm: number;
  status: TripStatus;
  stoppedAt: string;
  stops: { start: string; end: string; reason: string }[];
  consumedLiters: number;
  tolls: number;
}
export interface Fuel {
  id: string;
  vehicleId: string;
  date: string;
  liters: number;
  cost: number;
  km: number;
  fuel: string;
  full: boolean;
}
export interface Maintenance {
  id: string;
  vehicleId: string;
  type: 'Preventiva' | 'Corretiva';
  description: string;
  date: string;
  km: number;
  cost: number;
  status: 'Aberta' | 'Em andamento' | 'Concluída';
  interval: number;
}
export interface Settings {
  stopHours: number;
  consumptionTolerance: number;
  nearKm: number;
  permissions?: Partial<Record<Role, Partial<Record<PermissionSection, { view: boolean; write: boolean }>>>>;
}
export type PermissionSection = 'dashboard' | 'vehicles' | 'drivers' | 'trips' | 'finance' | 'maintenance' | 'alerts' | 'territory';
export interface Data {
  version: 1;
  vehicles: Vehicle[];
  drivers: Driver[];
  trips: Trip[];
  fuels: Fuel[];
  maintenances: Maintenance[];
  resolved: Record<string, string>;
  history: Alert[];
  settings: Settings;
}
export interface Alert {
  id: string;
  vehicleId: string;
  tripId?: string;
  kind: string;
  severity: 'Crítico' | 'Alto' | 'Médio' | 'Baixo';
  problem: string;
  impact: string;
  owner: string;
  action: string;
  resolvedAt?: string;
}
export interface Period {
  from: string;
  to: string;
}
