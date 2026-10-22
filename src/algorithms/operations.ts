import type { Alert, Data, Period, Trip } from '../types';
export const money = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    v,
  );
export const number = (v: number, d = 0) =>
  new Intl.NumberFormat('pt-BR', { maximumFractionDigits: d }).format(v);
export const date = (v: string) =>
  v
    ? new Date(v).toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '—';
export const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const inPeriod = (value: string, p?: Period) =>
  !p ||
  ((!p.from || new Date(value) >= new Date(p.from + 'T00:00:00')) &&
    (!p.to || new Date(value) <= new Date(p.to + 'T23:59:59.999')));
export const late = (t: Trip, now = new Date()) =>
  !['Planejada', 'Cancelada'].includes(t.status) &&
  new Date(t.arrival || now) > new Date(t.expected);
export const stoppedHours = (t: Trip, now = new Date()) =>
  t.stops.reduce(
    (sum, s) =>
      sum +
      (new Date(s.end || now).getTime() - new Date(s.start).getTime()) /
        3600000,
    0,
  );
export const costPerKm = (cost: number, km: number) => (km > 0 ? cost / km : 0);
export const averageConsumption = (km: number, liters: number) =>
  liters > 0 ? km / liters : 0;
export function metrics(d: Data, p?: Period) {
  const trips = d.trips.filter((t) =>
    inPeriod(t.status === 'Concluída' ? t.arrival : t.departure, p),
  );
  const completed = trips.filter((t) => t.status === 'Concluída');
  const km = completed.reduce((s, t) => s + t.endKm - t.startKm, 0);
  const consumed = completed.reduce((s, t) => s + t.consumedLiters, 0);
  const fuels = d.fuels.filter((f) => inPeriod(f.date, p));
  const fuelCost = fuels.reduce((s, f) => s + f.cost, 0);
  const maintenanceCost = d.maintenances
    .filter((m) => m.status === 'Concluída' && inPeriod(m.date, p))
    .reduce((s, m) => s + m.cost, 0);
  const tolls = completed.reduce((s, t) => s + t.tolls, 0);
  const cost = fuelCost + maintenanceCost + tolls;
  const eligible = trips.filter(
    (t) => !['Planejada', 'Cancelada'].includes(t.status),
  );
  return {
    trips,
    completed,
    km,
    consumed,
    fuelCost,
    maintenanceCost,
    tolls,
    cost,
    costKm: costPerKm(cost, km),
    costTrip: completed.length ? cost / completed.length : 0,
    consumption: averageConsumption(km, consumed),
    late: trips.filter((t) => late(t)),
    latePercent: eligible.length
      ? (trips.filter((t) => late(t)).length / eligible.length) * 100
      : 0,
    productivity: trips.filter((t) => t.status !== 'Cancelada').length
      ? (completed.length /
          trips.filter((t) => t.status !== 'Cancelada').length) *
        100
      : 0,
  };
}
export function vehicleConsumption(d: Data, id: string, p?: Period) {
  const ts = d.trips.filter(
    (t) =>
      t.vehicleId === id && t.status === 'Concluída' && inPeriod(t.arrival, p),
  );
  return averageConsumption(
    ts.reduce((s, t) => s + t.endKm - t.startKm, 0),
    ts.reduce((s, t) => s + t.consumedLiters, 0),
  );
}
export const severityRank = { Crítico: 0, Alto: 1, Médio: 2, Baixo: 3 };
export function alerts(d: Data, now = new Date()): Alert[] {
  const result: Alert[] = [];
  const add = (a: Alert) => result.push({ ...a, resolvedAt: d.resolved[a.id] });
  for (const t of d.trips) {
    const v = d.vehicles.find((v) => v.id === t.vehicleId);
    if (!v) continue;
    if (late(t, now) && t.status !== 'Concluída')
      add({
        id: `late-${t.id}-${t.expected}`,
        vehicleId: v.id,
        tripId: t.id,
        kind: 'Viagem atrasada',
        severity: 'Alto',
        problem: `${t.id} · ${v.plate}: ${t.destination} — prazo ${date(t.expected)}.`,
        impact: 'Entrega fora do prazo; risco ao nível de serviço.',
        owner: 'Operação',
        action:
          'Contatar o motorista, confirmar a causa e comunicar nova previsão ao cliente.',
      });
    if (t.status === 'Parada' && stoppedHours(t, now) > d.settings.stopHours)
      add({
        id: `stop-${t.id}-${t.stoppedAt}`,
        vehicleId: v.id,
        tripId: t.id,
        kind: 'Parada excessiva',
        severity: 'Crítico',
        problem: `${v.plate} parado há ${number(stoppedHours(t, now), 1)} h em ${v.city}.`,
        impact:
          'Possível interrupção de entrega. A causa precisa ser confirmada.',
        owner: 'Operação',
        action:
          'Verificar segurança do motorista e motivo da parada; acionar suporte se necessário.',
      });
  }
  for (const v of d.vehicles) {
    if (v.status === 'Inativo') continue;
    const next = v.lastServiceKm + v.interval;
    const remaining = next - v.km;
    if (remaining <= 0)
      add({
        id: `service-${v.id}-${next}`,
        vehicleId: v.id,
        kind: 'Manutenção vencida',
        severity: 'Crítico',
        problem: `${v.plate}: revisão vencida em ${number(-remaining)} km.`,
        impact: 'Risco de falha mecânica e indisponibilidade da frota.',
        owner: 'Manutenção',
        action:
          'Priorizar inspeção e abrir ordem de serviço antes de liberar o veículo.',
      });
    else if (remaining <= d.settings.nearKm)
      add({
        id: `near-${v.id}-${next}`,
        vehicleId: v.id,
        kind: 'Revisão próxima',
        severity: 'Baixo',
        problem: `${v.plate}: faltam ${number(remaining)} km para a revisão.`,
        impact: 'Planejamento antecipado evita paradas inesperadas.',
        owner: 'Manutenção',
        action:
          'Agendar revisão preventiva compatível com a programação de viagens.',
      });
    const consumption = vehicleConsumption(d, v.id);
    if (
      consumption > 0 &&
      consumption < v.reference * (1 - d.settings.consumptionTolerance / 100)
    )
      add({
        id: `consumption-${v.id}`,
        vehicleId: v.id,
        kind: 'Consumo elevado',
        severity: 'Médio',
        problem: `${v.plate}: ${number(consumption, 2)} km/L frente à referência ${number(v.reference, 2)} km/L.`,
        impact:
          'Menor eficiência pode elevar o custo. Carga, trajeto ou condição mecânica são hipóteses.',
        owner: 'Financeiro e Manutenção',
        action:
          'Comparar carga e trajeto; revisar condução, pneus e registros antes de concluir a causa.',
      });
  }
  for (const f of d.fuels) {
    if (f.liters > 0 && (f.cost / f.liters > 8.5 || f.cost / f.liters < 4))
      add({
        id: `fuel-${f.id}`,
        vehicleId: f.vehicleId,
        kind: 'Divergência de abastecimento',
        severity: 'Médio',
        problem: `${f.id}: preço de ${money(f.cost / f.liters)}/L fora da faixa demonstrativa R$ 4–8,50.`,
        impact:
          'Possível erro de lançamento; pode distorcer a análise financeira.',
        owner: 'Financeiro',
        action:
          'Conferir comprovante, litros e valor; corrigir o registro se necessário.',
      });
  }
  return result.sort(
    (a, b) => severityRank[a.severity] - severityRank[b.severity],
  );
}
export function chartData(d: Data, p?: Period) {
  const m = metrics(d, p);
  const days = new Map<
    string,
    {
      name: string;
      fuel: number;
      maintenance: number;
      tolls: number;
      total: number;
      planned: number;
      completed: number;
      liters: number;
    }
  >();
  const row = (s: string) => {
    const key = localDate(new Date(s));
    if (!days.has(key))
      days.set(key, {
        name: key,
        fuel: 0,
        maintenance: 0,
        tolls: 0,
        total: 0,
        planned: 0,
        completed: 0,
        liters: 0,
      });
    return days.get(key)!;
  };
  for (const f of d.fuels.filter((f) => inPeriod(f.date, p))) {
    row(f.date).fuel += f.cost;
    row(f.date).total += f.cost;
    row(f.date).liters += f.liters;
  }
  for (const o of d.maintenances.filter(
    (o) => o.status === 'Concluída' && inPeriod(o.date, p),
  )) {
    row(o.date).maintenance += o.cost;
    row(o.date).total += o.cost;
  }
  for (const t of m.trips) {
    row(t.departure).planned++;
    if (t.status === 'Concluída') {
      row(t.arrival).completed++;
      row(t.arrival).tolls += t.tolls;
      row(t.arrival).total += t.tolls;
    }
  }
  return [...days.values()].sort((a, b) => a.name.localeCompare(b.name));
}
