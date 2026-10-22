import type { Data, Trip, Vehicle, VehicleStatus, Maintenance } from '../types';
export function createMock(now = new Date()): Data {
  const at = (days: number, hour = 10) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  const cities = [
    ['São Paulo', -23.55, -46.63],
    ['Campinas', -22.9, -47.06],
    ['Curitiba', -25.43, -49.27],
    ['Belo Horizonte', -19.92, -43.94],
    ['Rio de Janeiro', -22.9, -43.17],
    ['Uberlândia', -18.92, -48.27],
    ['Goiânia', -16.68, -49.25],
    ['Brasília', -15.79, -47.88],
    ['Salvador', -12.97, -38.5],
    ['Recife', -8.05, -34.88],
    ['Porto Alegre', -30.03, -51.23],
    ['Fortaleza', -3.73, -38.52],
  ] as const;
  const statuses: VehicleStatus[] = [
    'Em viagem',
    'Em viagem',
    'Parado',
    'Disponível',
    'Em manutenção',
    'Disponível',
    'Em viagem',
    'Disponível',
    'Parado',
    'Em manutenção',
    'Disponível',
    'Inativo',
  ];
  const plates = [
    'NEX1A01',
    'NEX2B02',
    'NEX3C03',
    'NEX4D04',
    'NEX5E05',
    'NEX6F06',
    'NEX7G07',
    'NEX8H08',
    'NEX9I09',
    'NEX0J10',
    'NEX1K11',
    'NEX2L12',
  ];
  const vehicles: Vehicle[] = cities.map(([city, lat, lng], i) => ({
    id: `V${i + 1}`,
    plate: plates[i],
    model: ['Volvo FH 460', 'Scania R 450', 'Mercedes Actros 2651'][i % 3],
    year: 2021 + (i % 4),
    km: 120000 + i * 18500,
    fuel: 'Diesel S10',
    reference: 3.2 + (i % 3) * 0.2,
    status: statuses[i],
    lastServiceKm:
      120000 +
      i * 18500 -
      (i === 4 ? 24000 : i === 9 ? 21500 : i === 2 ? 19200 : 7000 + i * 600),
    interval: 20000,
    city,
    lat,
    lng,
  }));
  const drivers = [
    'Carlos Mendes',
    'Ana Oliveira',
    'Roberto Santos',
    'Juliana Costa',
    'Paulo Ferreira',
    'Marcos Lima',
    'Fernanda Alves',
    'Diego Ribeiro',
    'Luciana Souza',
    'André Martins',
  ].map((name, i) => ({
    id: `M${i + 1}`,
    name,
    document: `DEMO-${String(i + 1).padStart(4, '0')}`,
    contact: `(11) 90000-${String(1000 + i)}`,
    active: true,
    vehicleId: `V${i + 1}`,
  }));
  const trips: Trip[] = Array.from({ length: 20 }, (_, i) => {
    const vi =
      i < 5 ? [0, 1, 2, 6, 8][i] : i >= 18 ? [3, 5][i - 18] : (i - 5) % 10;
    const startKm = vehicles[vi].km - (i >= 5 && i < 18 ? 1000 : 0);
    const distance = 340 + (i % 7) * 95;
    return {
      id: `VG-${String(101 + i)}`,
      origin: cities[vi][0],
      destination: cities[(vi + 2) % 12][0],
      vehicleId: vehicles[vi].id,
      driverId:
        drivers[
          i < 5 ? [0, 1, 2, 6, 8][i] : i >= 18 ? [3, 5][i - 18] : (i - 5) % 10
        ].id,
      departure: at(i < 5 ? -1 : i >= 18 ? 1 : -(i - 4) * 2, 8),
      expected: at(i < 5 ? (i === 3 ? 1 : -1) : i >= 18 ? 2 : -(i - 4) * 2, 18),
      arrival: i >= 5 && i < 18 ? at(-(i - 4) * 2, i % 4 === 0 ? 20 : 17) : '',
      startKm,
      endKm: i >= 5 && i < 18 ? startKm + distance : 0,
      status:
        i < 5
          ? i === 2 || i === 4
            ? 'Parada'
            : 'Em andamento'
          : i >= 18
            ? 'Planejada'
            : 'Concluída',
      stoppedAt:
        i === 2
          ? new Date(now.getTime() - 6 * 3600000).toISOString()
          : i === 4
            ? new Date(now.getTime() - 3 * 3600000).toISOString()
            : '',
      stops:
        i === 2 || i === 4
          ? [
              {
                start: new Date(
                  now.getTime() - (i === 2 ? 6 : 3) * 3600000,
                ).toISOString(),
                end: '',
                reason: 'Parada demonstrativa — verificar operação',
              },
            ]
          : [],
      consumedLiters:
        i >= 5 && i < 18
          ? distance / (vi === 2 ? 2.1 : vehicles[vi].reference)
          : 0,
      tolls: i >= 5 && i < 18 ? 85 + (i % 5) * 25 : 0,
    };
  });
  for (const vehicle of vehicles) {
    const history = trips
      .filter((t) => t.vehicleId === vehicle.id && t.status === 'Concluída')
      .sort((a, b) => a.departure.localeCompare(b.departure));
    let odometer =
      vehicle.km - history.reduce((s, t) => s + t.endKm - t.startKm, 0);
    for (const trip of history) {
      const distance = trip.endKm - trip.startKm;
      trip.startKm = odometer;
      trip.endKm = odometer + distance;
      odometer = trip.endKm;
    }
  }
  const fuels = vehicles.flatMap((v, i) =>
    [0, 1, 2].map((j) => ({
      id: `AB-${i + 1}-${j}`,
      vehicleId: v.id,
      date: at(-27 + j * 9, 12),
      liters: 180 + i * 4,
      cost: (180 + i * 4) * (i === 8 && j === 2 ? 9.9 : 6.12 + j * 0.08),
      km: Math.round(
        v.km - (3 - j) * (180 + i * 4) * (i === 2 ? 2.1 : v.reference),
      ),
      fuel: v.fuel,
      full: true,
    })),
  );
  const maintenances: Maintenance[] = vehicles
    .filter((_, i) => i % 3 === 1)
    .flatMap((v, i) => [
      {
        id: `OS-${201 + i}`,
        vehicleId: v.id,
        type: 'Preventiva' as const,
        description: 'Troca de óleo e inspeção de freios',
        date: at(-15 + i * 2),
        km: v.lastServiceKm,
        cost: 1450 + i * 350,
        status: 'Concluída' as const,
        interval: 20000,
      },
    ]);
  maintenances.push(
    {
      id: 'OS-210',
      vehicleId: 'V5',
      type: 'Corretiva',
      description: 'Inspeção do sistema de freios',
      date: at(-1),
      km: vehicles[4].km,
      cost: 2800,
      status: 'Em andamento',
      interval: 20000,
    },
    {
      id: 'OS-211',
      vehicleId: 'V10',
      type: 'Preventiva',
      description: 'Revisão por quilometragem',
      date: at(-2),
      km: vehicles[9].km,
      cost: 1850,
      status: 'Aberta',
      interval: 20000,
    },
  );
  return {
    version: 1,
    vehicles,
    drivers,
    trips,
    fuels,
    maintenances,
    resolved: {},
    history: [],
    settings: { stopHours: 2, consumptionTolerance: 15, nearKm: 2000 },
  };
}
