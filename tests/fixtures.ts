import type { Data, Trip, Vehicle, VehicleStatus } from '../src/types';

/** Isolated operation-test data; this fixture is never imported by production code. */
export function createMock(now = new Date()): Data {
  const at = (days: number, hour = 10) => {
    const date = new Date(now); date.setDate(date.getDate() + days); date.setHours(hour, 0, 0, 0); return date.toISOString();
  };
  const statuses: VehicleStatus[] = ['Em viagem','Em viagem','Parado','Disponível','Em manutenção','Disponível','Em viagem','Disponível','Parado','Em manutenção','Disponível','Inativo'];
  const vehicles: Vehicle[] = Array.from({ length: 12 }, (_, i) => ({
    id: `V${i + 1}`, plate: `NEX${i + 1}A${String(i + 1).padStart(2, '0')}`,
    model: 'Caminhão de teste', year: 2022, km: 120000 + i * 1000, fuel: 'Diesel S10', reference: i === 2 ? 3.5 : 3.2,
    status: statuses[i], lastServiceKm: i === 4 ? 0 : 115000 + i * 1000, interval: 20000, city: '', lat: 0, lng: 0,
    axleCount: i === 4 ? 5 : null,
  }));
  const drivers = Array.from({ length: 10 }, (_, i) => ({ id: `M${i + 1}`, name: `Motorista de teste ${i + 1}`, document: `TEST-${i + 1}`, contact: '', active: true, vehicleId: `V${i + 1}` }));
  const assignments = [0,1,2,6,8,3,2,5,6,7,8,9,10,11,0,1,2,5,3,5];
  vehicles[6].lastServiceKm = vehicles[6].km - 19000;
  const trips: Trip[] = Array.from({ length: 20 }, (_, i) => {
    const vehicleIndex = assignments[i];
    const completed = i >= 5 && i < 18;
    const status: Trip['status'] = i < 5 ? (i === 2 || i === 4 ? 'Parada' : 'Em andamento') : i >= 18 ? 'Planejada' : 'Concluída';
    const startKm = vehicles[vehicleIndex].km - (completed ? 1000 : 0);
    const distance = 400 + i * 8;
    return {
      id: `VG-${101 + i}`, origin: `Origem de teste ${i + 1}`, destination: `Destino de teste ${i + 1}`,
      vehicleId: vehicles[vehicleIndex].id, driverId: `M${Math.min(vehicleIndex + 1, 10)}`,
      departure: at(i === 0 ? -1 : completed ? -i : i >= 18 ? 1 : 0, 8),
      expected: at(i === 0 ? -1 : i === 3 ? 1 : completed ? -i : i >= 18 ? 2 : 1, 18),
      arrival: completed ? at(i === 5 ? 0 : -i, 17) : '', startKm, endKm: completed ? startKm + distance : 0,
      status, stoppedAt: i === 2 ? at(0, 6) : '',
      stops: i === 2 ? [{ start: new Date(now.getTime() - 6 * 3600000).toISOString(), end: '', reason: 'test fixture' }] : [],
      consumedLiters: completed ? distance / (vehicleIndex === 2 ? 2 : 3.2) : 0, tolls: 0,
    };
  });
  vehicles[0].status = 'Em viagem'; vehicles[1].status = 'Em viagem'; vehicles[2].status = 'Parado'; vehicles[3].status = 'Disponível';
  vehicles[4].status = 'Em manutenção'; vehicles[6].status = 'Em viagem'; vehicles[8].status = 'Parado';
  return { version: 1, vehicles, drivers, trips, fuels: vehicles.map((v, i) => ({ id: `F${i}`, vehicleId: v.id, date: at(-1), liters: 100, cost: i === 0 ? 990 : 612, km: v.km, fuel: v.fuel, full: true })),
    maintenances: [{ id: 'OS-5', vehicleId: 'V5', type: 'Preventiva', description: 'teste', date: at(-1), km: vehicles[4].km, cost: 100, status: 'Em andamento', interval: 20000 }],
    resolved: {}, history: [], settings: { stopHours: 2, consumptionTolerance: 15, nearKm: 2000 } };
}
