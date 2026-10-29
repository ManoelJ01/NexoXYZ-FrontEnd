import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMock } from './fixtures';
import {
  metrics,
  late,
  stoppedHours,
  alerts,
  costPerKm,
  averageConsumption,
  vehicleConsumption,
  localDate,
} from '../src/algorithms/operations';
import { changeTrip } from '../src/services/store';
const now = new Date('2026-10-04T12:00:00Z');
test('base integrada: 12 veículos, 10 motoristas, 20 viagens e referências válidas', () => {
  const d = createMock(now);
  assert.equal(d.vehicles.length, 12);
  assert.equal(d.drivers.length, 10);
  assert.equal(d.trips.length, 20);
  for (const t of d.trips) {
    assert.ok(d.vehicles.some((v) => v.id === t.vehicleId));
    assert.ok(d.drivers.some((v) => v.id === t.driverId));
    assert.ok(new Date(t.expected) > new Date(t.departure));
    if (t.status === 'Concluída') {
      assert.ok(t.endKm > t.startKm);
      assert.ok(t.consumedLiters > 0);
    }
  }
  for (const v of d.vehicles) {
    const live = d.trips.filter(
      (t) =>
        t.vehicleId === v.id && ['Em andamento', 'Parada'].includes(t.status),
    );
    assert.ok(live.length <= 1);
    if (live.length)
      assert.equal(
        v.status,
        live[0].status === 'Parada' ? 'Parado' : 'Em viagem',
      );
  }
});
test('custo por km e consumo com denominador zero', () => {
  assert.equal(costPerKm(120, 40), 3);
  assert.equal(costPerKm(120, 0), 0);
  assert.equal(averageConsumption(300, 100), 3);
  assert.equal(averageConsumption(300, 0), 0);
});
test('consumo usa litros efetivos, independente de litros abastecidos', () => {
  const d = createMock(now);
  const before = metrics(d).consumption;
  d.fuels = d.fuels.map((f) => ({ ...f, liters: f.liters * 2 }));
  assert.equal(metrics(d).consumption, before);
  assert.ok(vehicleConsumption(d, 'V3') < d.vehicles[2].reference);
});
test('métricas usam custos e distâncias do mesmo período', () => {
  const d = createMock(now);
  const m = metrics(d);
  assert.equal(m.cost, m.fuelCost + m.maintenanceCost);
  assert.equal(m.estimatedTolls, m.tolls);
  assert.equal(m.costKm, m.cost / m.km);
  const empty = metrics(d, { from: '2028-01-01', to: '2028-01-02' });
  assert.equal(empty.cost, 0);
  assert.equal(empty.km, 0);
  assert.equal(empty.trips.length, 0);
  const day = localDate(now);
  const selected = metrics(d, { from: day, to: day });
  assert.ok(
    selected.trips.every(
      (t) =>
        localDate(
          new Date(t.status === 'Concluída' ? t.arrival : t.departure),
        ) === day,
    ),
  );
});
test('atraso: aberta e concluída após prazo, exclui planejada e cancelada', () => {
  const d = createMock(now);
  assert.ok(late(d.trips[0], now));
  assert.ok(!late(d.trips[3], now));
  assert.ok(!late(d.trips[18], now));
  const t = {
    ...d.trips[0],
    status: 'Concluída' as const,
    arrival: new Date(
      new Date(d.trips[0].expected).getTime() + 1,
    ).toISOString(),
  };
  assert.ok(late(t, now));
  assert.ok(!late({ ...t, status: 'Cancelada' }, now));
});
test('tempo parado soma intervalos abertos e encerrados', () => {
  const d = createMock(now);
  assert.equal(stoppedHours(d.trips[2], now), 6);
  const t = {
    ...d.trips[2],
    stops: [
      {
        start: '2026-10-03T00:00:00Z',
        end: '2026-10-03T02:00:00Z',
        reason: 'a',
      },
      { start: '2026-10-04T11:00:00Z', end: '', reason: 'b' },
    ],
  };
  assert.equal(stoppedHours(t, now), 3);
});
test('alertas automáticos e classificação por criticidade', () => {
  const d = createMock(now);
  const a = alerts(d, now);
  for (const kind of [
    'Viagem atrasada',
    'Parada excessiva',
    'Manutenção vencida',
    'Revisão próxima',
    'Consumo elevado',
    'Divergência de abastecimento',
  ])
    assert.ok(
      a.some((x) => x.kind === kind),
      kind,
    );
  assert.equal(a[0].severity, 'Crítico');
  for (const alert of a)
    assert.ok(alert.problem && alert.impact && alert.owner && alert.action);
});
test('viagem: iniciar, parar, retomar e encerrar sincroniza frota', () => {
  let d = createMock(now);
  const id = d.trips[18].id;
  d = changeTrip(d, id, 'Em andamento', now);
  assert.equal(d.vehicles[3].status, 'Em viagem');
  d = changeTrip(d, id, 'Parada', now);
  assert.equal(d.vehicles[3].status, 'Parado');
  d = changeTrip(d, id, 'Em andamento', new Date(now.getTime() + 3600000));
  assert.equal(
    d.trips[18].stops[0].end,
    new Date(now.getTime() + 3600000).toISOString(),
  );
  const start = d.trips[18].startKm;
  d = changeTrip(
    d,
    id,
    'Concluída',
    new Date(now.getTime() + 7200000),
    start + 500,
    150,
  );
  assert.equal(d.vehicles[3].status, 'Disponível');
  assert.equal(d.vehicles[3].km, start + 500);
  assert.equal(d.trips[18].consumedLiters, 150);
});
test('impede conflitos de veículo, motorista e encerramento inválido', () => {
  const d = createMock(now);
  assert.throws(() => changeTrip(d, d.trips[0].id, 'Concluída', now, 0, 0));
  assert.throws(() => changeTrip(d, d.trips[5].id, 'Em andamento', now));
  d.vehicles[3].status = 'Em manutenção';
  assert.throws(() => changeTrip(d, d.trips[18].id, 'Em andamento', now));
  d.vehicles[3].status = 'Disponível';
  d.trips[18].driverId = d.trips[0].driverId;
  assert.throws(() => changeTrip(d, d.trips[18].id, 'Em andamento', now));
});
test('resolução de alertas mantém condição reconhecida e revisão corrige ocorrência', () => {
  const d = createMock(now);
  const alert = alerts(d, now).find(
    (a) => a.kind === 'Manutenção vencida' && a.vehicleId === 'V5',
  )!;
  d.resolved[alert.id] = now.toISOString();
  assert.ok(alerts(d, now).find((a) => a.id === alert.id)?.resolvedAt);
  d.vehicles[4].lastServiceKm = d.vehicles[4].km;
  assert.ok(!alerts(d, now).some((a) => a.id === alert.id));
});
test('regras configuráveis alteram diagnósticos', () => {
  const d = createMock(now);
  assert.ok(alerts(d, now).some((a) => a.kind === 'Parada excessiva'));
  d.settings.stopHours = 12;
  assert.ok(!alerts(d, now).some((a) => a.kind === 'Parada excessiva'));
  d.settings.consumptionTolerance = 90;
  assert.ok(!alerts(d, now).some((a) => a.kind === 'Consumo elevado'));
});
